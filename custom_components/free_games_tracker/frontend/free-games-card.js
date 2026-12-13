const DEFAULT_URL = "https://store.epicgames.com/free-games";

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const sanitizeUrl = (url) => {
  if (typeof url !== "string") return DEFAULT_URL;
  return /^https?:\/\//i.test(url) ? url : DEFAULT_URL;
};

const formatDate = (isoDate, format) => {
  if (!isoDate || typeof isoDate !== "string") return "";
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const [, , month, day] = match;
  return format === "mmdd" ? `${month}/${day}` : `${day}/${month}`;
};

const interpolate = (template, vars) => {
  if (!template) return "";
  return String(template).replace(
    /\$title|\$rating|\$release|\$runtime|\$studio|\$date|\$synopsis/g,
    (token) => vars[token] ?? ""
  );
};

class FreeGamesCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
    this._lastSignature = "";
  }

  setConfig(config) {
    if (!config || !config.entity) {
      throw new Error("Please define an entity (e.g. sensor.free_games).");
    }
    this._config = {
      title: "",
      max: 10,
      date: "ddmm",
      border_radius: "12px",
      accent_color: "#0b0d12",
      line1_text: "Metacritic: $rating",
      line2_text: "$date",
      line3_text: "$studio",
      hide_empty: false,
      ...config,
    };
    this._lastSignature = "";
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    const count = Math.max(1, this._itemCount || 1);
    return count * 2;
  }

  _render() {
    if (!this._hass || !this._config.entity) return;

    const stateObj = this._hass.states[this._config.entity];
    const rawData = stateObj?.attributes?.data;
    const list = Array.isArray(rawData)
      ? rawData
      : typeof rawData === "string"
        ? (() => {
            try {
              return JSON.parse(rawData);
            } catch {
              return [];
            }
          })()
        : [];

    const games = list.slice(1, 1 + (Number(this._config.max) || 10));
    this._itemCount = games.length;

    const signature = JSON.stringify({
      config: this._config,
      games,
      state: stateObj?.state,
    });
    if (signature === this._lastSignature) return;
    this._lastSignature = signature;

    if (!games.length && this._config.hide_empty) {
      this.style.display = "none";
      this.shadowRoot.innerHTML = "";
      return;
    }
    this.style.display = "";

    const radius = escapeHtml(this._config.border_radius || "12px");
    const accent = escapeHtml(this._config.accent_color || "#0b0d12");

    const cardsHtml = games.length
      ? games
          .map((game) => {
            const image = game.fanart || game.poster || "";
            const formattedDate = formatDate(
              game.airdate || game.runtime,
              this._config.date
            );
            const vars = {
              $title: game.title || "",
              $rating: game.rating || "N/A",
              $release: formattedDate,
              $runtime: game.runtime || "",
              $studio: game.studio || "",
              $date: formattedDate,
              $synopsis: game.synopsis || "",
            };

            const title = escapeHtml(game.title || "Free Game");
            const line1 = escapeHtml(interpolate(this._config.line1_text, vars));
            const line2 = escapeHtml(interpolate(this._config.line2_text, vars));
            const line3 = escapeHtml(interpolate(this._config.line3_text, vars));
            const url = escapeHtml(sanitizeUrl(game.url));

            const linesHtml = [line1, line2, line3]
              .filter((l) => l.trim().length > 0)
              .map((l) => `<div class="fg-meta">${l}</div>`)
              .join("");

            return `
              <a
                class="fg-item"
                href="${url}"
                target="_blank"
                rel="noopener noreferrer"
                title="${title}"
              >
                <div
                  class="fg-bg"
                  style="background-image: url('${escapeHtml(image)}');"
                ></div>
                <div class="fg-scrim"></div>
                <div class="fg-content">
                  <div class="fg-title">${title}</div>
                  ${linesHtml}
                </div>
                <div class="fg-action" aria-hidden="true">
                  <ha-icon icon="mdi:open-in-new"></ha-icon>
                </div>
              </a>
            `;
          })
          .join("")
      : `<div class="fg-empty">No free games available right now.</div>`;

    const headerHtml = this._config.title
      ? `<div class="fg-header">${escapeHtml(this._config.title)}</div>`
      : "";

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          --fg-radius: ${radius};
          --fg-accent: ${accent};
        }
        ha-card {
          overflow: hidden;
        }
        .fg-header {
          padding: 16px 16px 4px 16px;
          font-size: 20px;
          font-weight: 500;
          color: var(--primary-text-color);
        }
        .fg-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 12px;
        }
        .fg-item {
          position: relative;
          display: flex;
          align-items: center;
          min-height: 128px;
          border-radius: var(--fg-radius);
          overflow: hidden;
          text-decoration: none;
          color: #ffffff;
          background-color: var(--fg-accent);
          border: 1px solid rgba(255, 255, 255, 0.1);
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
          cursor: pointer;
          transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
        }
        .fg-item:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.5);
          border-color: rgba(255, 255, 255, 0.28);
        }
        .fg-item:active {
          transform: translateY(0);
        }
        .fg-bg {
          position: absolute;
          top: 0;
          right: 0;
          bottom: 0;
          width: 65%;
          background-position: center;
          background-size: cover;
          background-repeat: no-repeat;
        }
        .fg-scrim {
          position: absolute;
          inset: 0;
          background: linear-gradient(
            90deg,
            var(--fg-accent) 0%,
            var(--fg-accent) 36%,
            color-mix(in srgb, var(--fg-accent) 82%, transparent) 56%,
            color-mix(in srgb, var(--fg-accent) 18%, transparent) 100%
          );
        }
        .fg-content {
          position: relative;
          z-index: 1;
          padding: 14px 44px 14px 16px;
          max-width: 64%;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .fg-title {
          font-size: 18px;
          font-weight: 700;
          line-height: 1.2;
          margin-bottom: 4px;
          color: #ffffff;
          text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .fg-meta {
          font-size: 13px;
          line-height: 1.35;
          color: rgba(255, 255, 255, 0.88);
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .fg-action {
          position: absolute;
          top: 10px;
          right: 10px;
          z-index: 2;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(0, 0, 0, 0.52);
          color: #ffffff;
          backdrop-filter: blur(4px);
          transition: background-color 0.16s ease;
        }
        .fg-item:hover .fg-action {
          background: var(--primary-color, #03a9f4);
        }
        .fg-action ha-icon {
          --mdc-icon-size: 16px;
        }
        .fg-empty {
          padding: 16px;
          color: var(--secondary-text-color);
          font-size: 14px;
        }
      </style>
      <ha-card>
        ${headerHtml}
        <div class="fg-list">
          ${cardsHtml}
        </div>
      </ha-card>
    `;
  }
}

if (!customElements.get("free-games-card")) {
  customElements.define("free-games-card", FreeGamesCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "free-games-card")) {
  window.customCards.push({
    type: "free-games-card",
    name: "Free Games Card",
    preview: false,
    description:
      "Displays current free promotional games with rounded fanart cards and direct claim links.",
  });
}
