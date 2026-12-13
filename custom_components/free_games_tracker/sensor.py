import logging
from typing import List
from bs4 import BeautifulSoup
import homeassistant.helpers.config_validation as cv
import requests
import voluptuous as vol
from aiohttp import ClientSession
from homeassistant import config_entries, const, core
from homeassistant.components.sensor import PLATFORM_SCHEMA
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.entity import Entity
from homeassistant.util.dt import utc_from_timestamp
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from .const import (
    BASE_URL,
    CONF_COUNTRY,
    CONF_LOCALE,
    CONF_ALLOW_COUNTRIES,
    DEFAULT_POSTER,
    DOMAIN,
    ICON,
    SCAN_INTERVAL,
)

PLATFORM_SCHEMA = PLATFORM_SCHEMA.extend(
    {
        vol.Required(CONF_LOCALE): cv.string,
        vol.Required(CONF_COUNTRY): cv.string,
        vol.Required(CONF_ALLOW_COUNTRIES): cv.string,
    }
)

_LOGGER = logging.getLogger(__name__)


def _extract_image_url(key_images: list[dict], preferred_types: tuple[str, ...]) -> str:
    """Return the first matching image URL by type, or fallback to the first image."""
    if not key_images:
        return DEFAULT_POSTER

    by_type = {
        img.get("type"): img.get("url")
        for img in key_images
        if img.get("type") and img.get("url")
    }
    for img_type in preferred_types:
        if img_type in by_type:
            return by_type[img_type]

    return key_images[0].get("url") or DEFAULT_POSTER


def _build_game_url(game: dict) -> str:
    """Build the Epic Games Store URL for claiming a promotional game."""
    slug: str | None = None

    for mappings_key in ("catalogNs", "offerMappings"):
        mappings = game.get(mappings_key)
        if isinstance(mappings, dict):
            mappings = mappings.get("mappings")
        if isinstance(mappings, list):
            for mapping in mappings:
                if mapping.get("pageType") == "productHome" and mapping.get("pageSlug"):
                    slug = mapping["pageSlug"]
                    break
        if slug:
            break

    if not slug:
        for field in ("productSlug", "urlSlug"):
            candidate = game.get(field)
            if isinstance(candidate, str) and candidate and candidate != "[]":
                if field == "urlSlug" and "mysterygame" in candidate.lower():
                    continue
                slug = candidate.removesuffix("/home")
                break

    if not slug:
        return "https://store.epicgames.com/free-games"

    slug = slug.lstrip("/")
    section = "bundles" if game.get("offerType") == "BUNDLE" else "p"
    return f"https://store.epicgames.com/{section}/{slug}"


async def async_setup_entry(
    hass: core.HomeAssistant,
    config_entry: config_entries.ConfigEntry,
    async_add_entities,
) -> None:
    """Setup sensor platform."""
    config = hass.data[DOMAIN][config_entry.entry_id]

    session = async_get_clientsession(hass)
    sensors = [
        FreeGamesSensor(
            locale=config[CONF_LOCALE],
            country=config[CONF_COUNTRY],
            allow_countries=config[CONF_ALLOW_COUNTRIES],
            name="Free Games",
            session=session,
        )
    ]
    async_add_entities(sensors, update_before_add=True)


class FreeGamesSensor(Entity):
    """Free Games sensor class."""

    def __init__(
        self,
        locale: int,
        country: str,
        allow_countries: str,
        name: str,
        session: ClientSession,
    ) -> None:
        self._locale = locale
        self._country = country
        self._allow_countries = allow_countries
        self.session = session
        self._name = name
        self._games = []
        self._last_updated = const.STATE_UNKNOWN

    @property
    def locale(self) -> str:
        return self._locale

    @property
    def country(self) -> str:
        return self._country

    @property
    def allow_countries(self) -> str:
        return self._allow_countries

    @property
    def url(self):
        return f"{BASE_URL}/freeGamesPromotions?locale={self.locale}&country={self.country}&allowCountries={self.allow_countries}"

    @property
    def name(self) -> str:
        """Name."""
        return self._name

    @property
    def state(self) -> str:
        """State."""
        return len(self.games)

    @property
    def last_updated(self):
        """Returns date when it was last updated."""
        if self._last_updated != "unknown":
            stamp = float(self._last_updated)
            return utc_from_timestamp(int(stamp))

    @property
    def games(self) -> List[dict]:
        """Games."""
        return self._games

    @property
    def icon(self) -> str:
        """Icon."""
        return ICON

    @property
    def extra_state_attributes(self) -> dict:
        """Attributes."""
        return {
            "data": self.games,
        }

    @property
    def headers(self) -> dict:
        """Headers."""
        return {
            "User-Agent": "Mozilla/5.0",
        }

    def get_score_metacritic(self, game_name: str) -> str:
        """Get Metacritic score."""
        search_url = f"https://www.metacritic.com/search/{game_name}/?category=13"
        response = requests.get(search_url, headers=self.headers)
        response.raise_for_status()
        soup = BeautifulSoup(response.text, "html.parser")
        try:
            game_score = soup.find(
                "div", class_="c-siteReviewScore"
            ).get_text()
        except AttributeError:
            game_score = "N/A"
        return game_score

    def update(self) -> None:
        """Update sensor."""
        _LOGGER.debug("%s - Running update", self.name)
        retry_strategy = Retry(
            total=3,
            status_forcelist=[400, 401, 500, 502, 503, 504],
            allowed_methods=["GET"],
        )
        adapter = HTTPAdapter(max_retries=retry_strategy)
        http = requests.Session()
        http.mount("https://", adapter)

        games = http.get(self.url, headers=self.headers)
        parsed_games = games.json()["data"]["Catalog"]["searchStore"]["elements"]
        if games.ok:
            self._games.clear()
            self._games = [
                {
                    "title_default": "$title",
                    "line1_default": "$rating",
                    "line2_default": "$release",
                    "line3_default": "$runtime",
                    "line4_default": "$studio",
                    "icon": "mdi:arrow-down-bold",
                }
            ]
            self._games.extend(
                [
                    dict(
                        title=game.get("title"),
                        poster=_extract_image_url(
                            game.get("keyImages", []),
                            ("OfferImageTall", "Thumbnail", "OfferImageWide"),
                        ),
                        fanart=_extract_image_url(
                            game.get("keyImages", []),
                            ("OfferImageWide", "DieselStoreFrontWide", "Thumbnail"),
                        ),
                        url=_build_game_url(game),
                        rating=self.get_score_metacritic(game.get("title")),
                        synopsis=game.get("description"),
                        studio=game["seller"]["name"],
                        runtime=game["viewableDate"].split("T")[0],
                        release="$date",
                        airdate=game["viewableDate"].split("T")[0],
                    )
                    for game in parsed_games
                    if game.get("promotions")
                    and game["promotions"].get("promotionalOffers")
                    and game.get("price", {}).get("totalPrice", {}).get("originalPrice", 0)
                    == game.get("price", {}).get("totalPrice", {}).get("discount", -1)
                ]
            )

            _LOGGER.debug("Payload received: %s", games.json())
        else:
            _LOGGER.debug("Error received: %s", games.content)
