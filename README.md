# Haven — Smart Home Dashboard

React + Vite frontend, FastAPI backend, MQTT bridge. No login — open it on your LAN.

## Directory structure

```
.
├── backend
│   ├── data
│   │   ├── cameras.json
│   │   ├── devices.json
│   │   ├── profile.json
│   │   ├── scenes.json
│   │   └── settings.json
│   ├── mqtt_bridge.py
│   ├── __pycache__
│   │   ├── mqtt_bridge.cpython-314.pyc
│   │   └── server.cpython-314.pyc
│   ├── requirements.txt
│   └── server.py
├── frontend
│   ├── index.html
│   ├── node_modules
│   │   ├── csstype
│   │   ├── detect-libc
│   │   ├── fdir
│   │   ├── lightningcss
│   │   ├── lightningcss-linux-x64-gnu
│   │   ├── lightningcss-linux-x64-musl
│   │   ├── nanoid
│   │   ├── @oxc-project
│   │   ├── picocolors
│   │   ├── picomatch
│   │   ├── postcss
│   │   ├── react
│   │   ├── react-dom
│   │   ├── @rolldown
│   │   ├── rolldown
│   │   ├── scheduler
│   │   ├── source-map-js
│   │   ├── tinyglobby
│   │   ├── @types
│   │   ├── typescript
│   │   ├── vite
│   │   └── @vitejs
│   ├── package.json
│   ├── package-lock.json
│   ├── src
│   │   ├── App.tsx
│   │   ├── components
│   │   ├── hooks
│   │   ├── index.css
│   │   ├── lib
│   │   ├── main.tsx
│   │   └── pages
│   ├── tsconfig.json
│   └── vite.config.ts
└── README.md
```

## Run it (production layout)

```bash
# 1. Frontend build
cd frontend
npm install
npm run build                 # outputs frontend/dist

# 2. Backend (serves the built frontend + API on one port)
cd ../backend
python -m venv .venv && .venv\Scripts\activate    # Windows; use `source .venv/bin/activate` on Linux/macOS
pip install -r requirements.txt
python server.py              # listens on 0.0.0.0:8000
```

Then from any device on your LAN open:

```
http://<YOUR-PC-LAN-IP>:8000
```

Check firewall allows inbound TCP 8000.

## Run it (development, hot reload)

```bash
cd backend && pip install -r requirements.txt && python server.py   # :8000
cd ../frontend && npm install && npm run dev                        # :5173, proxies /api + /ws to :8000
```
Open `http://localhost:5173` (or `http://<LAN-IP>:5173`).

## MQTT topic contract

Configured in **Settings → MQTT broker** (host, port, base topic). Default base topic: `smarthome`.

| Direction | Topic | Payload |
|---|---|---|
| frontend → device | `{base}/switch/{id}/set` | `on` or `off` |
| device → dashboard | `{base}/switch/{id}/state` | `on` or `off` |
| frontend → climate | `{base}/climate/set` | JSON string, e.g. `{"mode":"cool","target":23}` |
| device → dashboard | `{base}/climate/state` | same shape (optional) |
| sensor → dashboard | `{base}/sensors/{room}` | JSON string, e.g. `{"temperature":22.5,"humidity":48}` |
| frontend → alarm | `{base}/alarm/set` | `arm` or `disarm` |
| device → dashboard | `{base}/alarm/state` | `armed`, `disarmed`, or `triggered` (toast alert) |

State updates reach the browser over the `/ws` WebSocket — the UI refreshes live without polling.

Default switch device IDs: `living-room-lights`, `kitchen-lights`, `bedroom-lights`, `outdoor-lights`
(edit `backend/data/devices.json` to add/rename devices; the UI reads them from the API).

## Weather

The backend proxies **Open-Meteo** at `GET /api/weather/summary` (no API key needed). The frontend polls it every **5 minutes**. Location is set in **Settings → Location & weather**.

## Feature toggles

**Settings → Features** enables/disables: CCTV, Smart switches, Alarm & security, Climate & sensors, Energy monitoring. Disabling a feature hides its widgets app-wide (persisted to `backend/data/settings.json`).

## Notes / assumptions

- **No auth by design** (LAN-only). Don't expose port 8000 to the internet.
- **CCTV**: the camera widget plays any MP4/WebM/HLS URL you configure per camera (Settings → Cameras). RTSP cameras need a proxy (e.g. `mediamtx`) that exposes HLS/MP4 — browsers can't play raw RTSP.
- **Energy** widget is sample data until you publish power readings; add an `energy` topic handler if you have a meter.
- All settings persist in `backend/data/*.json`; delete the folder to reset.
