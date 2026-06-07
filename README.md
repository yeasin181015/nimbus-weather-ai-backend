# Weather Backend

Express + TypeScript proxy for the [WeatherAI](https://weather-ai.co) API. Holds the API key server-side, exposes a stable `/api/*` surface to the frontend, and adds an OSM-Nominatim helper for city search and reverse geocoding.

## Prerequisites

- **Node.js 20+** (`node --version`)
- **npm 10+** (ships with Node)
- A **WeatherAI API key** — sign up at <https://weather-ai.co/dashboard> and copy the `wai_…` token from the API Keys panel.

## Setup

```bash
cd weather-backend
npm install
```

Create `.env` in this directory:

```ini
PORT=5000
WEATHER_API_KEY=wai_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
WEATHER_API_BASE=https://api.weather-ai.co
```

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `WEATHER_API_KEY` | yes | — | Bearer token sent to WeatherAI on every request. Server exits if missing. |
| `PORT` | no | `5000` | Local port the proxy listens on. |
| `WEATHER_API_BASE` | no | `https://api.weather-ai.co` | Upstream base URL. Override only for staging/mocks. |

## Scripts

```bash
npm run dev      # tsx watch — restarts on save
npm run build    # tsc compile to dist/
npm start        # runs the compiled dist/index.js
```

## Endpoints

All `/api/*` GET endpoints accept the same query params as the upstream WeatherAI route they wrap (typically `lat`, `lon`, `days`, `units`, `lang`, `ai`).

| Method | Path | Upstream | Plan |
| --- | --- | --- | --- |
| GET | `/api/weather` | `/v1/weather` | Free+ |
| GET | `/api/current` | `/v1/current` | Free+ |
| GET | `/api/hourly` | `/v1/hourly` | Free+ |
| GET | `/api/daily` | `/v1/daily` | Free+ |
| GET | `/api/weather-geo` | `/v1/weather-geo` | Free+ |
| GET | `/api/usage` | `/v1/usage` | Free+ |
| GET | `/api/trees/quota` | `/v1/trees/quota` | Free+ |
| GET | `/api/trees/history` | `/v1/trees/history` | Free+ |
| POST | `/api/trees/analyze` | `/v1/trees/analyze` (multipart) | Free+ (5/mo) |
| GET | `/api/geocode?q=…` | OSM Nominatim search | — |
| GET | `/api/reverse-geocode?lat=…&lon=…` | OSM Nominatim reverse | — |

`POST /api/trees/analyze` takes a `multipart/form-data` body with an `image` field (JPG/PNG/WEBP, ≤ 20 MB) and optional `farmerId`, `county`, `landAcres`, `location`, `notes` text fields.

## How it works

- `cors()` allows the frontend dev server (5173) to call the proxy.
- `forwardJson()` rebuilds the upstream URL from `req.query`, attaches `Authorization: Bearer <key>`, and streams the response through with the original status code and content-type.
- Image uploads use `multer.memoryStorage()` and are re-wrapped as a `FormData` for the upstream `fetch`.
- Geocode + reverse-geocode hit OSM Nominatim directly (no key needed) and normalize the response into a small shape the frontend consumes.

## Project layout

```
weather-backend/
├── src/
│   └── index.ts     all routes + proxy logic
├── .env             your secrets (never commit)
├── package.json
└── tsconfig.json
```

## Troubleshooting

- **`WEATHER_API_KEY is not set in .env`** on startup → the server exits intentionally; create `.env` and restart.
- **`401` from any `/api/*` route** → key is missing, malformed, or revoked. Check the API Keys panel.
- **`403` from a route** → that endpoint requires Pro/Scale. Your key is on Free.
- **`429`** → monthly quota exhausted on the Free plan (1,000 weather requests, 5 tree analyses). Resets on a 30-day rolling window.
- **CORS errors in the browser** → make sure you're calling the proxy at `http://localhost:5000`, not the upstream WeatherAI URL.
