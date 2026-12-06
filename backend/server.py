"""Haven smart-home dashboard backend.

- Serves the built React frontend (../frontend/dist) over LAN.
- REST API under /api/* for settings, profile, devices and scenes.
- WebSocket /ws for live MQTT state updates (switches, sensors, alarm).
- Proxies Open-Meteo weather so the frontend needs no extra CORS handling.

Run:
    python server.py            # http://0.0.0.0:8000
or:
    uvicorn server:app --host 0.0.0.0 --port 8000
"""
import json
import os
import re
import threading
import time
import copy
import asyncio
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import httpx

from mqtt_bridge import MqttBridge

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
FRONTEND_DIST = (BASE_DIR.parent / "frontend" / "dist").resolve()

app = FastAPI(title="Haven Smart Home", version="1.0.0")

# LAN access, no auth: allow any origin for the API in case the frontend is
# served from a different port (dev mode) during development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DEFAULT_SETTINGS = {
    "features": {"cctv": True, "switches": True, "alarm": True, "climate": True, "energy": False},
    "mqtt": {
        "broker_host": os.getenv("MQTT_BROKER_HOST", "localhost"),
        "broker_port": int(os.getenv("MQTT_BROKER_PORT", "1883")),
        "base_topic": os.getenv("MQTT_BASE_TOPIC", "smarthome"),
        "username": os.getenv("MQTT_USERNAME", ""),
        "password": os.getenv("MQTT_PASSWORD", ""),
    },
    "location": {"latitude": 2.9935, "longitude": 101.7870, "label": "Kajang, Selangor, Malaysia"},
    "weather_interval_seconds": 300,
}

DEFAULT_PROFILE = {
    "name": "Alex Lawson",
    "home_name": "My home",
    "email": "",
    "unit_temperature": "celsius",
    "theme": "light",
}

DEFAULT_DEVICES: list[dict] = []  # devices are discovered live via MQTT heartbeats

DEFAULT_CAMERAS = [
    {"id": "front-entrance", "name": "Front entrance", "stream_url": ""},
    {"id": "back-garden", "name": "Back garden", "stream_url": ""},
]


def load_json(name: str, default):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    path = DATA_DIR / name
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            pass
    
    saved = copy.deepcopy(default)
    path.write_text(json.dumps(saved, indent=2), encoding="utf-8")
    return saved


def save_json(name: str, data) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / name).write_text(json.dumps(data, indent=2), encoding="utf-8")


settings = load_json("settings.json", DEFAULT_SETTINGS)
profile = load_json("profile.json", DEFAULT_PROFILE)
devices = load_json("devices.json", DEFAULT_DEVICES)
# Normalize legacy/missing fields so every device has the full shape.
for _d in devices:
    _d.setdefault("name", None)
    _d.setdefault("room", "Unassigned")
    _d.setdefault("type", "switch")
    _d.setdefault("gang_count", 0)
    _d.setdefault("states", [])
    _d.setdefault("switch_names", [])
    _d.setdefault("online", False)
    _d["registered"] = bool(_d.get("name"))
cameras = load_json("cameras.json", DEFAULT_CAMERAS)
scenes: dict[str, list[dict]] = load_json("scenes.json", [])

activity_log: list[dict] = []  # in-memory, newest first, capped at 100

bridge = MqttBridge()
bridge.base = settings["mqtt"]["base_topic"]
bridge.host = settings["mqtt"]["broker_host"]
bridge.port = int(settings["mqtt"]["broker_port"])
bridge.set_credentials(settings["mqtt"].get("username", ""), settings["mqtt"].get("password", ""))

# ---------------- auto-detected switch devices (MQTT heartbeats) ----------------
# Matches {base}/indoor/switches/{mac}/status for any base topic (or none).
# Searched rather than anchored so a leading slash / multi-level base can't break it.
SWITCH_STATUS_RE = re.compile(r"indoor/switches/(?P<mac>[^/]+)/status", re.I)
HEARTBEAT_TIMEOUT = 10.0  # no status for this long -> device shown offline
SWITCH_OFFLINE, SWITCH_STATE = "switch-offline", "switch-state"


def _dev_payload(dev: dict) -> dict:
    """Wire shape of one device for REST + websocket."""
    return {
        "id": dev["id"],
        "name": dev.get("name"),
        "room": dev.get("room", "Unassigned"),
        "type": dev.get("type", "switch"),
        "gang_count": dev.get("gang_count", 0),
        "states": list(dev.get("states", [])),
        "switch_names": list(dev.get("switch_names", [])),
        "online": bool(dev.get("online")),
        "registered": bool(dev.get("name")),
    }


def _find_device(mac: str) -> dict | None:
    mac = mac.strip().upper()
    return next(
        (d for d in devices if d["id"].upper() == mac),
        None
    )


def _parse_status_payload(payload: str) -> list[bool] | None:
    """Extract the switch bitmask from a heartbeat, e.g. 'online, 0011'.

    The last comma-separated token that is 1-4 chars of 0/1 wins.
    Rightmost char = switch index 0 (LSB).
    Device reports INVERTED logic (bit 1 = OFF), so bits are flipped here —
    everything downstream sees true = ON.
    """
    for token in reversed([t.strip() for t in payload.split(",")]):
        if re.fullmatch(r"[01]{1,4}", token):
            value = int(token, 2)
            return [not bool((value >> i) & 1) for i in range(len(token))]
    return None


def _handle_switch_status(topic: str, payload: str) -> None:
    m = SWITCH_STATUS_RE.search(topic)
    if not m:
        return
    mac = m.group("mac").strip().upper()
    states = _parse_status_payload(payload)
    if not mac or states is None:
        return
    dev = _find_device(mac)
    new_device = dev is None
    if new_device:
        dev = {"id": mac, "name": None, "room": "Unassigned", "type": "switch"}
        devices.append(dev)
    was_offline = not dev.get("online")
    dev["last_seen"] = time.time()
    dev["online"] = True
    if dev.get("gang_count") != len(states):
        dev["gang_count"] = len(states)
        # a device that reports more gang bits than it had before: extend names/states
        if len(dev.get("switch_names", [])) < len(states):
            dev["switch_names"] = list(dev.get("switch_names", [])) + [f"Switch {i + 1}" for i in range(len(dev.get("switch_names", [])), len(states))]
    changed = dev.get("states") != states
    if changed:
        dev["states"] = states
    if new_device or changed or was_offline:  # don't write to disk on every 1 Hz heartbeat
        save_json("devices.json", devices)
    if new_device:
        log_activity("bolt", f"New switch device discovered: {mac}", "Auto-detect — assign a name in the Smart switches widget")
    if new_device or changed or was_offline:
        # note: 'type' must come AFTER the spread — _dev_payload also has a 'type' field
        bridge.push({**_dev_payload(dev), "type": SWITCH_STATE})


bridge.on_event = _handle_switch_status


def _switch_watchdog() -> None:
    """Mark devices offline when their 1 Hz heartbeat stops (runs in a daemon thread)."""
    while True:
        time.sleep(2)
        now = time.time()
        for dev in devices:
            if dev.get("online") and now - float(dev.get("last_seen", 0)) > HEARTBEAT_TIMEOUT:
                dev["online"] = False
                save_json("devices.json", devices)
                bridge.push({"type": SWITCH_OFFLINE, "id": dev["id"]})


threading.Thread(target=_switch_watchdog, daemon=True).start()


def apply_device_state(dev: dict, states: list[bool]) -> None:
    """Send ONE full-state command for the device and record intent.

    Payload is a bitmask string, rightmost char = switch 1 (LSB), e.g. states
    [off, on, off, on] -> "1010" published once to {base}/indoor/switches/{mac}.
    """
    if dev.get("name") is None:
        raise HTTPException(409, f"Device '{dev['id']}' has no name yet — assign it in the Smart switches widget first")
    n = max(dev.get("gang_count", 1), len(states))
    # Device expects INVERTED logic (bit 1 = OFF): flip logical states before masking.
    mask = sum(1 << i for i, on in enumerate(states) if not on)
    try:
        bridge.publish(f"indoor/switches/{dev['id']}", format(mask, f"0{n}b"))
    except Exception as exc:  # broker down — still record intent
        log_activity("bolt", f"{dev['name']}: MQTT publish failed ({exc})", "Devices")
        raise HTTPException(502, f"MQTT publish failed: {exc}")
    dev["states"] = list(states)
    save_json("devices.json", devices)
    bridge.push({**_dev_payload(dev), "type": SWITCH_STATE})


def log_activity(icon: str, title: str, sub: str) -> None:
    entry = {"icon": icon, "title": title, "sub": sub, "ts": time.time()}
    activity_log.insert(0, entry)
    del activity_log[100:]


# ---------------- models ----------------
class FeatureToggle(BaseModel):
    feature: str
    enabled: bool


class ClimateCommand(BaseModel):
    mode: str | None = None  # auto | cool | heat | off
    target: float | None = None


class SwitchStatesIn(BaseModel):
    states: list[bool]


class BatchActionIn(BaseModel):
    action: str  # all_on | all_off


class RegisterDeviceIn(BaseModel):
    name: str
    room: str = "Unassigned"
    switch_names: list[str] = []


class SceneIn(BaseModel):
    name: str
    switches: list[dict] | None = None  # [{id, states}] per detected device; null => capture current state
    climate_mode: str | None = None
    climate_target: float | None = None


# ---------------- core REST ----------------
@app.get("/api/devices/topics")
def list_device_topics():
    """MQTT topic contract for every known switch device, for external
    controllers (e.g. MCP servers) that publish commands directly.

    Command topic:  {base}/indoor/switches/{id}      payload: bitmask string,
                    rightmost char = switch 1 (LSB), e.g. "0011" = switches 1-2 on
    Feedback topic: {base}/indoor/switches/{id}/status  payload from device,
                    e.g. "online, 0011" (~1 Hz heartbeat; read it to verify actuation)
    """
    return {
        "base_topic": bridge.base,
        "command_topic_template": "{base}/indoor/switches/{id}",
        "feedback_topic_template": "{base}/indoor/switches/{id}/status",
        "devices": [
            {
                **_dev_payload(d),
                "command_topic": f"{bridge.base}/indoor/switches/{d['id']}",
                "feedback_topic": f"{bridge.base}/indoor/switches/{d['id']}/status",
            }
            for d in devices
        ],
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "mqtt_connected": bridge.connected,
        "mqtt_last_message": bridge.last_message_ts,
        "time": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/state")
def full_state():
    """Everything the UI needs on first load."""
    return {
        "settings": settings,
        "profile": profile,
        "devices": [_dev_payload(d) for d in devices],
        "cameras": cameras,
        "scenes": scenes,
        "mqtt_connected": bridge.connected,
    }


# ---------------- settings ----------------
@app.get("/api/settings")
def get_settings():
    return settings


@app.put("/api/settings/features/{feature}")
def set_feature(feature: str, body: FeatureToggle):
    if feature not in DEFAULT_SETTINGS["features"]:
        raise HTTPException(404, f"Unknown feature '{feature}'")
    settings["features"][feature] = body.enabled
    save_json("settings.json", settings)
    log_activity("settings", f"{feature.title()} {'enabled' if body.enabled else 'disabled'}", "Settings")
    return settings


@app.put("/api/settings/mqtt")
def set_mqtt(cfg: dict):
    for key in ("broker_host", "broker_port", "base_topic", "username", "password"):
        if key in cfg:
            settings["mqtt"][key] = str(cfg[key]) if key in ("username", "password") else cfg[key]
    save_json("settings.json", settings)
    # Reconnect the bridge with the new values.
    try:
        bridge.client.loop_stop()
    except Exception:
        pass
    bridge.host = str(settings["mqtt"]["broker_host"])
    bridge.port = int(settings["mqtt"]["broker_port"])
    bridge.base = str(settings["mqtt"]["base_topic"]).strip("/")
    bridge.set_credentials(settings["mqtt"].get("username", ""), settings["mqtt"].get("password", ""))
    import threading
    threading.Thread(target=bridge.start, daemon=True).start()
    return settings


@app.put("/api/settings/location")
def set_location(loc: dict):
    for key in ("latitude", "longitude", "label"):
        if key in loc:
            settings["location"][key] = loc[key]
    save_json("settings.json", settings)
    return settings


# ---------------- profile ----------------
@app.get("/api/profile")
def get_profile():
    return profile


@app.put("/api/profile")
def update_profile(data: dict):
    for key in DEFAULT_PROFILE:
        if key in data:
            profile[key] = data[key]
    save_json("profile.json", profile)
    return profile


# ---------------- devices / switches ----------------
@app.get("/api/devices")
def list_devices():
    return [_dev_payload(d) for d in devices]


@app.post("/api/devices/{device_id}/switches")
def set_device_switches(device_id: str, body: SwitchStatesIn):
    """Set the full state of one multi-gang switch device — exactly ONE MQTT command."""
    device = _find_device(device_id)
    if not device:
        raise HTTPException(404, f"Unknown device '{device_id}'")
    states = [bool(s) for s in body.states[: device.get("gang_count", len(body.states))]]
    apply_device_state(device, states)
    log_activity("bulb", f"{device['name']}: " + ", ".join(f"{device['switch_names'][i] if i < len(device.get('switch_names', [])) else 'Switch ' + str(i + 1)} {'on' if s else 'off'}" for i, s in enumerate(states)), "Manual control")
    return _dev_payload(device)


@app.post("/api/devices/batch")
def batch_switches(body: BatchActionIn):
    """All-on / all-off across every named device. Each device gets exactly one command."""
    if body.action not in ("all_on", "all_off"):
        raise HTTPException(400, "action must be 'all_on' or 'all_off'")
    on = body.action == "all_on"
    touched = [d for d in devices if d.get("name") and d.get("gang_count")]
    for device in touched:
        apply_device_state(device, [on] * int(device["gang_count"]))
    log_activity("bulb", f"All switches turned {'on' if on else 'off'} ({len(touched)} device{'s' if len(touched) != 1 else ''})", "Manual control")
    return {"action": body.action, "devices": [d["id"] for d in touched]}


@app.post("/api/devices/{mac}/register")
def register_device(mac: str, body: RegisterDeviceIn):
    """Name a detected (heartbeat-seen) device and its individual switches.

    Also serves as rename/edit for already-registered devices.
    """
    device = _find_device(mac)
    if not device:
        raise HTTPException(404, f"Device '{mac}' has never heartbeated — is it powered on and publishing?")
    name = (body.name or "").strip()
    if not name:
        raise HTTPException(400, "Device name is required")
    gang = int(device.get("gang_count") or 0)
    switch_names = [s.strip() for s in body.switch_names]
    if switch_names and len(switch_names) != gang:
        raise HTTPException(400, f"Expected {gang} switch name(s) for this {gang}-gang device, got {len(switch_names)}")
    if not switch_names:
        existing = [s for s in device.get("switch_names", []) if s]
        switch_names = existing[:gang] + [f"Switch {i + 1}" for i in range(len(existing[:gang]), gang)]
    device["name"] = name
    device["room"] = (body.room or "Unassigned").strip() or "Unassigned"
    device["switch_names"] = switch_names
    save_json("devices.json", devices)
    log_activity("bulb", f"Device {mac} named '{name}' ({gang}-gang)", "Auto-detect")
    bridge.push({**_dev_payload(device), "type": SWITCH_STATE})
    return _dev_payload(device)


@app.delete("/api/devices/{device_id}")
def delete_device(device_id: str):
    """Remove a device from local data — assigned or unassigned.

    If the physical device keeps publishing heartbeats it will be re-detected
    and re-added as an unassigned device on its next heartbeat.
    """
    device = _find_device(device_id)
    if not device:
        raise HTTPException(404, f"Unknown device '{device_id}'")
    devices.remove(device)
    save_json("devices.json", devices)
    label = device.get("name") or "Unassigned"
    log_activity("bolt", f"Device {device['id']} deleted ('{label}')", "Devices")
    bridge.push({"type": "switch-deleted", "id": device["id"]})
    return {"deleted": device["id"]}


# ---------------- climate ----------------
@app.post("/api/climate")
def set_climate(cmd: ClimateCommand):
    payload = {}
    if cmd.mode is not None:
        payload["mode"] = cmd.mode.lower()
    if cmd.target is not None:
        payload["target"] = cmd.target
    if not payload:
        raise HTTPException(400, "Nothing to send")
    try:
        bridge.publish("climate/set", json.dumps(payload))
    except Exception as exc:
        raise HTTPException(502, f"MQTT publish failed: {exc}")
    log_activity("temp", f"Climate set to {cmd.mode or ''} {f'{cmd.target}°' if cmd.target else ''}".strip(), "Home climate")
    bridge.push({"type": "climate", **payload})
    return payload


# ---------------- alarm / security ----------------
@app.post("/api/alarm/{action}")
def set_alarm(action: str):
    if action not in ("arm", "disarm"):
        raise HTTPException(400, "action must be 'arm' or 'disarm'")
    try:
        bridge.publish("alarm/set", action)
    except Exception as exc:
        raise HTTPException(502, f"MQTT publish failed: {exc}")
    log_activity("shield", f"Alarm {action}ed", "Security")
    return {"action": action}


# ---------------- scenes ----------------
@app.get("/api/scenes")
def list_scenes():
    return scenes


@app.post("/api/scenes")
def create_scene(scene: SceneIn):
    entry = {
        "name": scene.name,
        "switches": scene.switches if scene.switches is not None else [
            {"id": d["id"], "states": list(d.get("states", []))} for d in devices if d.get("name") and d.get("gang_count")
        ],
        "climate_mode": scene.climate_mode,
        "climate_target": scene.climate_target,
    }
    scenes = [s for s in scenes if s["name"] != scene.name]
    scenes.append(entry)
    save_json("scenes.json", scenes)
    return entry


@app.delete("/api/scenes/{name}")
def delete_scene(name: str):
    before = len(scenes)
    scenes[:] = [s for s in scenes if s["name"] != name]
    if len(scenes) == before:
        raise HTTPException(404, f"Scene '{name}' not found")
    save_json("scenes.json", scenes)
    return {"deleted": name}


@app.post("/api/scenes/{name}/activate")
def activate_scene(name: str):
    scene = next((s for s in scenes if s["name"] == name), None)
    if not scene:
        raise HTTPException(404, f"Scene '{name}' not found")
    sent = []
    # New-style per-device state lists; fall back to legacy flat bool[] (index i => device i).
    entries = scene.get("switches") or []
    if entries and isinstance(entries[0], dict):
        for entry in entries:
            device = next((d for d in devices if d["id"] == entry.get("id")), None)
            if not device or not device.get("name"):
                continue
            states = [bool(s) for s in entry.get("states", [])][: int(device["gang_count"])]
            apply_device_state(device, states)
            sent.append(f"{device['name']}: {''.join('1' if s else '0' for s in reversed(states))}")
    else:
        for i, state in enumerate(entries):
            if i >= len(devices) or not devices[i].get("name"):
                continue
            device = devices[i]
            states = [bool(state)] * int(device["gang_count"])
            apply_device_state(device, states)
            sent.append(f"{device['name']} {'on' if state else 'off'}")
    if scene.get("climate_mode") is not None or scene.get("climate_target") is not None:
        payload = {
            k: v
            for k, v in (("mode", scene.get("climate_mode")), ("target", scene.get("climate_target")))
            if v is not None
        }
        try:
            bridge.publish("climate/set", json.dumps(payload))
        except Exception as exc:
            raise HTTPException(502, f"MQTT publish failed: {exc}")
    log_activity("clock", f"Scene '{name}' activated", "Automation")
    return {"scene": name, "commands": sent}


BUILTIN_SCENE_ACTIONS = {
    "Home": "all_on",
    "Away": "all_off",
    "Good night": "all_off",
}


@app.post("/api/scenes/builtin/{name}/activate")
def activate_builtin_scene(name: str):
    """Built-in quick scenes: one full-state command per device, never one per switch."""
    if name not in BUILTIN_SCENE_ACTIONS:
        raise HTTPException(404, f"Unknown built-in scene '{name}'")
    on = BUILTIN_SCENE_ACTIONS[name] == "all_on"
    touched = 0
    for device in devices:
        if device.get("name") and device.get("gang_count"):
            apply_device_state(device, [on] * int(device["gang_count"]))
            touched += 1
    log_activity("clock", f"Scene '{name}' activated ({touched} device{'s' if touched != 1 else ''})", "Automation")
    return {"scene": name, "devices": touched}


# ---------------- cameras ----------------
@app.get("/api/cameras")
def list_cameras():
    return cameras


@app.put("/api/cameras/{camera_id}/stream")
def set_camera_stream(camera_id: str, body: dict):
    cam = next((c for c in cameras if c["id"] == camera_id), None)
    if not cam:
        raise HTTPException(404, f"Unknown camera '{camera_id}'")
    cam["stream_url"] = (body.get("stream_url") or "").strip()
    save_json("cameras.json", cameras)
    return cam


# ---------------- activity ----------------
@app.get("/api/activity")
def get_activity():
    return activity_log


# ---------------- weather proxy (Open-Meteo) ----------------
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"


@app.get("/api/weather")
def weather(lat: float | None = None, lon: float | None = None):
    loc = settings["location"]
    latitude = lat if lat is not None else loc["latitude"]
    longitude = lon if lon is not None else loc["longitude"]
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code",
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
        "timezone": "auto",
        "forecast_days": 1,
    }
    try:
        async def _fetch():
            async with httpx.AsyncClient(timeout=10) as client:
                r = await client.get(WEATHER_URL, params=params)
                r.raise_for_status()
                return r.json()

        import asyncio
        data = asyncio.run(_fetch())
    except Exception as exc:
        raise HTTPException(502, f"Open-Meteo request failed: {exc}")
    return data


WMO_CODES = {
    0: ("Clear sky", "sun"), 1: ("Mainly clear", "sun"), 2: ("Partly cloudy", "cloud-sun"), 3: ("Overcast", "cloud"),
    45: ("Fog", "fog"), 48: ("Depositing rime fog", "fog"),
    51: ("Light drizzle", "rain"), 53: ("Drizzle", "rain"), 55: ("Dense drizzle", "rain"),
    61: ("Slight rain", "rain"), 63: ("Rain", "rain"), 65: ("Heavy rain", "rain"),
    66: ("Freezing rain", "snow-rain"), 67: ("Heavy freezing rain", "snow-rain"),
    71: ("Slight snowfall", "snow"), 73: ("Snowfall", "snow"), 75: ("Heavy snowfall", "snow"),
    77: ("Snow grains", "snow"),
    80: ("Rain showers", "rain"), 81: ("Heavy rain showers", "rain"), 82: ("Violent rain showers", "rain"),
    85: ("Snow showers", "snow"), 86: ("Heavy snow showers", "snow"),
    95: ("Thunderstorm", "thunder"), 96: ("Thunderstorm with hail", "thunder"), 99: ("Thunderstorm with heavy hail", "thunder"),
}


@app.get("/api/weather/summary")
def weather_summary(lat: float | None = None, lon: float | None = None):
    raw = weather(lat, lon)
    cur = raw.get("current", {})
    daily = raw.get("daily", {})
    code = int(cur.get("weather_code", 0))
    desc, icon = WMO_CODES.get(code, ("Unknown", "cloud"))
    return {
        "location": settings["location"].get("label", ""),
        "temperature": cur.get("temperature_2m"),
        "feels_like": cur.get("apparent_temperature"),
        "humidity": cur.get("relative_humidity_2m"),
        "wind_speed": cur.get("wind_speed_10m"),
        "description": desc,
        "icon": icon,
        "high": (daily.get("temperature_2m_max") or [None])[0],
        "low": (daily.get("temperature_2m_min") or [None])[0],
        "precipitation_probability": (daily.get("precipitation_probability_max") or [None])[0],
        "updated_at": cur.get("time"),
    }


# ---------------- websocket: live MQTT updates ----------------

@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    q = bridge.subscribe()

    try:
        await ws.send_json({
            "type": "hello",
            "mqtt_connected": bridge.connected,
        })

        while True:
            msg = await asyncio.to_thread(q.get)
            await ws.send_json(msg)

    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        bridge.unsubscribe(q)


# ---------------- serve the built frontend ----------------
@app.exception_handler(404)
async def spa_fallback(request, exc):
    if request.url.path.startswith("/api"):
        raise HTTPException(404, "Not found")
    index = FRONTEND_DIST / "index.html"
    if index.exists():
        return FileResponse(index)
    raise HTTPException(
        404,
        "Frontend build not found. Run: cd frontend && npm install && npm run build",
    )





if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


# ---------------- startup ----------------
@app.on_event("startup")
def _startup():
    import threading
    threading.Thread(target=bridge.start, daemon=True).start()


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)
