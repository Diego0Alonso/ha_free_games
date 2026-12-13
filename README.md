![hacs_badge](https://img.shields.io/badge/hacs-custom-orange.svg)

# Free Games Custom Integration for Home Assistant

Custom integration for Home Assistant to track free games promotions (currently powered by **Epic Games Store**, designed to support additional storefronts).

## Features

- **100% Free Games Only**: Filters active promotions using the `promotions` field and compares `originalPrice` with `discount` so only completely free games are listed (excluding partially discounted titles).
- **Modern Home Assistant & Python Compatibility**: Uses `async_forward_entry_setups`, `urllib3.util.retry.Retry` (`allowed_methods`), and updated async handling compatible with Python 3.12+ / 3.13+.
- **Improved Error Handling & Logging**: Clearer API error reporting and debug logging for troubleshooting.
- **Card Ready**: Formats game metadata (poster, Metacritic rating, release date, synopsis, publisher) for use with `upcoming-media-card`.

## Install

### Installation via HACS (Custom Repository)

Have HACS installed, this will allow you to update easily.

Adding Free Games to HACS can be done using this button:

[![image](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Diego0Alonso&repository=ha_free_games&category=integration)

If the button above doesn't work, add `https://github.com/Diego0Alonso/ha_free_games` as a custom repository of type Integration in HACS.

- Click Install on the `Free Games` integration.
- Restart Home Assistant.

### Manual installation

- Copy `free_games_tracker` folder from [latest release](https://github.com/Diego0Alonso/ha_free_games/releases/latest) to your `<config dir>/custom_components/` directory.
- Restart Home Assistant.

## Configuration

Adding Free Games to your Home Assistant instance can be done via the UI using this button:

[![image](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start?domain=free_games_tracker)

### Manual Configuration

If the button above doesn't work, you can also perform the following steps manually:

- Navigate to your Home Assistant instance.
- In the sidebar, click Settings.
- From the Setup menu, select: Devices & Services.
- In the lower right corner, click the Add integration button.
- In the list, search and select `Free Games`.
- Follow the on-screen instructions to complete the setup.

## Debugging

To enable debug for Free Games integration, add following to your `configuration.yaml`:

```yaml
logger:
  default: info
  logs:
    custom_components.free_games_tracker: debug
```

## Make a card

To view Free Games information, follow an example of a card. Remember to install the [upcoming-media-card](https://github.com/NemesisRE/upcoming-media-card).

```yaml
type: custom:upcoming-media-card
entity: sensor.free_games
title: Free Games
max: 10
image_style: fanart
date: ddmm
line1_text: "Metacritic: $rating"
```

After setup, the card above will show only 100% free promotional games:

![Free Games card preview](images/card-preview.png)

## Credits

This project is a fork of [ha_epic_games](https://github.com/hudsonbrendon/ha_epic_games), originally created by [Hudson Brendon](https://github.com/hudsonbrendon), and is distributed under the [MIT License](LICENSE).
