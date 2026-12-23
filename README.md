# Spotter AI — Weather-Aware Truck Routing

A production-quality full-stack logistics SaaS web application built with **React + TypeScript + Vite + MapLibre GL JS** and **Python + Django + Django REST Framework**. It helps freight dispatchers and truck drivers select the safest road route by combining real alternative road routing, ETA-aligned hourly weather forecasts, load-weight wind rules, and deterministic risk-based ranking.

---

## Features

- **Geocoding Autocomplete:** Fast search-as-you-type location suggestions powered by **Photon (Komoot)** with **Nominatim** fallback and server-side caching.
- **Multi-Provider Alternative Routing:** Generates up to **3 distinct real road routes** using **OSRM** (`alternatives=3`), supplemented by **Valhalla** (`alternates=2`), plus optional **OpenRouteService** (`ORS_API_KEY`). Duplicate corridors are filtered out and never artificially duplicated.
- **ETA-Aligned Checkpoints:** Interpolates checkpoints along the actual GeoJSON route geometry at **10, 25, or 50-mile** intervals, calculating the truck's estimated arrival time and exact midpoint segment mileage at each point.
- **Live Weather Intelligence:** Batch-fetches hourly wind speed (`mph`), rain intensity (`in/hr`), snowfall intensity (`in/hr`), temperature, and WMO condition codes from **Open-Meteo** matched to each checkpoint's ETA. Missing or out-of-horizon values remain explicitly unavailable and are never fabricated.
- **Exact Risk & Load Engine:** Evaluates wind, rain, and snow risk thresholds and applies truck load-weight escalation rules in a standalone, fully unit-tested Python module.
- **Deterministic Route Recommendation:** Ranks routes lexicographically by safety guard (No Travel avoidance), fewest Severe miles, fewest High miles, lowest segment-weighted average risk, and shortest travel time — with clear rationale and safety warnings.
- **Interactive WebGL Map & 0–48h Weather Heatmap:** Built with **MapLibre GL JS**, supporting route switching, risk-colored checkpoint dots, weather popups on click, dark/satellite basemap toggle, fit-to-route controls, and a smooth **0–48 hour forecast slider** with play/pause animation and Risk/Wind/Rain/Snow metric modes.
- **Persistent Route History:** Saves recent analyses to SQLite via Django ORM so the Overview dashboard displays real history and summary metrics (with meaningful empty states when no data exists).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide React, MapLibre GL JS, Recharts |
| **Backend** | Python 3.13, Django 5.2, Django REST Framework, django-cors-headers, WhiteNoise, Gunicorn |
| **Database** | SQLite (via Django ORM, zero external setup for local dev) |
| **Geocoding API** | Photon (`photon.komoot.io`) + Nominatim fallback |
| **Routing API** | OSRM (`router.project-osrm.org`) + Valhalla (`valhalla1.openstreetmap.de`) + optional OpenRouteService |
| **Weather API** | Open-Meteo Forecast API (`api.open-meteo.com`) |
| **Mapping** | MapLibre GL JS with OpenStreetMap raster tiles (`tile.openstreetmap.org`) + Esri Satellite toggle |

---

## Exact Weather Risk & Load Rules

| Condition | Low (0) | Moderate (25) | High (50) | Severe (75) | No Travel (100) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Wind (mph)** | `< 25` | `25 – 34` (`<35`) | `35 – 44` (`<45`) | `45 – 54` (`<55`) | `≥ 55` |
| **Rain (in/hr)** | `< 0.10` | `0.10 – 0.25` | `0.25 – 0.50` | `0.50 – 1.00` | `> 1.00` |
| **Snow (in/hr)** | `< 0.5` | `0.5 – 1.0` | `1.0 – 2.0` | `2.0 – 3.0` | `> 3.0` |

**Load-Weight Escalation Rules** (applied after combining the highest risk across wind, rain, and snow; never downgrades a worse hazard):

1. **Wind ≥ 55 mph:** `No Travel` for every load weight.
2. **Wind 45–54 mph AND load > 30,000 lb:** Escalates to `No Travel`.
3. **Wind 35–44 mph AND load > 40,000 lb:** Escalates to `Severe`.

**Recommendation Priority:**

1. Safety guard: travelable routes always rank ahead of routes containing `No Travel` segments.
2. Fewest **Severe** weather miles (segment-weighted).
3. Fewest **High** weather miles (segment-weighted).
4. Lowest distance-weighted **average risk** score.
5. Shortest estimated **travel time**.

If **every** route contains `No Travel` segments, no route is labeled safe and a critical warning banner is displayed.

---

## Architecture

```text
SpotterAI-Weather-Aware-Truck-Routing/
├── backend/
│   ├── config/             # Django settings, URLs, WSGI/ASGI
│   ├── routing/
│   │   ├── geocoding.py    # Photon autocomplete + Nominatim fallback + cache
│   │   ├── provider.py     # OSRM + Valhalla + optional ORS + deduplication
│   │   └── checkpoints.py  # Haversine polyline interpolation, ETA & segment miles
│   ├── weather/
│   │   └── provider.py     # Open-Meteo batch hourly forecast & 0-48h window
│   ├── risk_engine/
│   │   └── classifier.py   # Pure Python threshold & load rule engine
│   ├── recommendations/
│   │   └── ranker.py       # Deterministic lexicographical route ranker
│   ├── api/                # Thin DRF views, serializers, model & orchestrator
│   ├── tests/              # Unit & API tests (24 tests)
│   ├── requirements.txt
│   ├── Procfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/     # RouteMap, RoutePlanForm, RouteComparisonCards, etc.
│   │   ├── hooks/          # Shared RouteAnalysis React context
│   │   ├── layouts/        # AppLayout (sidebar, mobile drawer, top header)
│   │   ├── pages/          # Overview, Plan, Analysis, Weather Intel, About
│   │   ├── services/       # Typed API client
│   │   ├── types/          # TypeScript interfaces
│   │   ├── utils/          # Risk styles & formatting helpers
│   │   └── styles/         # Tailwind v4 tokens & MapLibre overrides
│   ├── vercel.json
│   └── .env.example
└── render.yaml
```

### API Endpoints

- `GET  /api/health/` — Service and database health check.
- `GET  /api/geocode/?q=<query>&limit=6` — Location autocomplete suggestions.
- `GET  /api/weather/current/?lat=<lat>&lon=<lon>` — Live current weather telemetry.
- `POST /api/routes/analyze/` — End-to-end routing, checkpoint sampling, ETA weather, risk scoring, recommendation, and persistence.
- `GET  /api/analyses/` — Recent saved analyses and aggregate stats.
- `GET  /api/analyses/<id>/` — Retrieve a full persisted analysis.
- `DELETE /api/analyses/<id>/` — Delete a persisted analysis.

---

## Local Setup & Running

### 1. Backend (Django)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\activate
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env   # Windows: copy .env.example .env
python manage.py migrate
python manage.py runserver 8000
```

> **Note:** Open-Meteo, Photon/Nominatim, OSRM, and Valhalla work out of the box with **no API keys required**.

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
cp .env.example .env   # Optional; Vite proxies /api to http://127.0.0.1:8000 in dev
npm run dev
```

Open `http://localhost:5173`.

---

## Testing & Verification

### Backend Unit & API Tests

```bash
cd backend
.venv\Scripts\python.exe manage.py test tests -v 2
```

Covers wind/rain/snow thresholds & boundary values, all load rules (including `30,000` vs `30,001` lb and `40,000` vs `40,001` lb), no-downgrade invariant, missing/partial weather handling, checkpoint generation & segment-mile conservation, ETA interpolation, all 4 recommendation tie-breakers, No Travel safety guards, input validation, and persistence.

### Frontend Typecheck & Production Build

```bash
cd frontend
npm run typecheck
npm run build
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Required |
| :--- | :--- | :--- |
| `DJANGO_SECRET_KEY` | Django cryptographic secret key | Yes (prod) |
| `DJANGO_DEBUG` | `True` locally, `False` in production | Yes |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated allowed hostnames | Yes (prod) |
| `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins | Yes |
| `ORS_API_KEY` | Optional OpenRouteService API key (primary HGV routing) | No |
| `EXTERNAL_API_TIMEOUT_SECONDS` | HTTP timeout for external APIs (default `15`) | No |
| `OPEN_METEO_BASE_URL`, `OSRM_BASE_URL`, `VALHALLA_BASE_URL`, `PHOTON_BASE_URL`, `NOMINATIM_BASE_URL` | Optional endpoint overrides | No |

### Frontend (`frontend/.env`)

| Variable | Description | Required |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Deployed Django API origin (empty in dev uses Vite proxy) | Yes (prod) |
| `VITE_MAP_STYLE_URL` | Optional custom MapLibre style URL | No |

---

## Deployment

### Backend → Render
1. Connect the repository in Render using `render.yaml` (or create a Web Service with Root Directory `backend`).
2. Set `DJANGO_ALLOWED_HOSTS` (your Render domain) and `CORS_ALLOWED_ORIGINS` (your Vercel URL).
3. Health check path is `/api/health/`.

### Frontend → Vercel
1. Import the repository with Root Directory `frontend`.
2. Set environment variable `VITE_API_BASE_URL` to your deployed Render backend URL (e.g. `https://your-api.onrender.com`).
3. `vercel.json` handles SPA client-side routing rewrites automatically.

---

## Known Limitations

1. **Public Demo Routing Instances:** OSRM and Valhalla public servers are fair-use services. For certain corridors where fewer than 3 truly distinct highways exist, fewer than 3 routes are returned and the limitation is clearly displayed rather than duplicating a route. Also, public OSRM/Valhalla use passenger-car road graphs by default; configure `ORS_API_KEY` to switch primary routing to OpenRouteService `driving-hgv`.
2. **Weather Heatmap Layer:** Open-Meteo provides hourly point forecasts rather than radar raster tiles. The 0–48 hour corridor heatmap is therefore rendered as a **checkpoint-interpolated WebGL heatmap** built strictly from real Open-Meteo hourly forecast points along the route.
3. **Forecast Horizon:** Open-Meteo forecasts extend up to 16 days ahead. Checkpoints with ETAs outside the returned window are marked `Outside forecast horizon` / `Unavailable` instead of inventing values.
