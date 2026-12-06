"""MQTT bridge.

Connects to the broker, publishes string commands, and fans received
state/sensor messages out to every connected WebSocket client.

Default topic layout (base topic configurable via MQTT_BASE_TOPIC):
  {base}/indoor/switches/{mac}/status  -> device heartbeat ~1 Hz, e.g. "online, 0011"
                                          (bitmask, 1-4 chars, rightmost char = switch 1 / LSB)
  {base}/indoor/switches/{mac}         <- command: full switch state, e.g. "0011"
  {base}/climate/set         <- command: JSON string, e.g. {"mode":"auto","target":23}
  {base}/climate/state       -> optional echo of climate settings
  {base}/sensors/{room}      -> JSON string, e.g. {"temperature":22.5,"humidity":48}
  {base}/alarm/set           <- command: "arm" | "disarm"
  {base}/alarm/state         -> "armed" | "disarmed" | "triggered"
"""
import os
import queue
import threading
import time

import paho.mqtt.client as mqtt


class MqttBridge:
    def __init__(self) -> None:
        self.host = os.getenv("MQTT_BROKER_HOST", "localhost")
        self.port = int(os.getenv("MQTT_BROKER_PORT", "1883"))
        self.username = os.getenv("MQTT_USERNAME", "")
        self.password = os.getenv("MQTT_PASSWORD", "")
        self.base = os.getenv("MQTT_BASE_TOPIC", "smarthome").strip("/")

        self.client = mqtt.Client(
            callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
            client_id=f"haven-{os.getpid()}",
        )
        self.set_credentials(self.username, self.password)

        self.connected = False
        self.last_message_ts: float | None = None
        self.on_event = None  # optional callable(topic: str, payload: str)

        self._subs: set[queue.Queue] = set()
        self._lock = threading.Lock()

    def set_credentials(self, username: str | None, password: str | None) -> None:
        """Set broker credentials; blank/None means an unauthenticated broker."""
        self.username = (username or "").strip()
        self.password = password or ""
        if self.username:
            self.client.username_pw_set(self.username, self.password)
        else:
            self.client.username_pw_set(None, None)  # clears any previously set credentials

    # ---- websocket fan-out ----
    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=200)
        with self._lock:
            self._subs.add(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._lock:
            self._subs.discard(q)

    def push(self, msg: dict) -> None:
        """Broadcast a message to all connected websocket clients."""
        self._fanout(msg)

    def _fanout(self, msg: dict) -> None:
        with self._lock:
            subs = list(self._subs)
        for q in subs:
            try:
                q.put_nowait(msg)
            except queue.Full:
                pass  # slow consumer; drop rather than block the broker thread

    # ---- paho callbacks (run on the paho network thread) ----
    def _on_connect(self, client, userdata, flags, reason_code, properties=None):
        self.connected = True
        for t in (
            f"{self.base}/indoor/switches/+/status",
            f"{self.base}/climate/state",
            f"{self.base}/sensors/#",
            f"{self.base}/alarm/state",
        ):
            client.subscribe(t)
        self._fanout({"type": "mqtt-status", "connected": True})

    def _on_disconnect(self, client, userdata, flags, reason_code, properties=None):
        self.connected = False
        self._fanout({"type": "mqtt-status", "connected": False})

    def _on_message(self, client, userdata, msg) -> None:
        payload = msg.payload.decode("utf-8", errors="replace")
        self.last_message_ts = time.time()
        self._fanout({"type": "mqtt-message", "topic": msg.topic, "payload": payload})
        if self.on_event is not None:
            try:
                self.on_event(msg.topic, payload)
            except Exception:  # never let a logging bug kill the broker loop
                pass

    # ---- public API ----
    def publish(self, subtopic: str, payload: str) -> None:
        """Publish a string command under the base topic."""
        topic = f"{self.base}/{subtopic.strip('/')}"
        result = self.client.publish(topic, str(payload))
        if result.rc != mqtt.MQTT_ERR_SUCCESS:
            raise RuntimeError(f"MQTT publish failed for {topic}")

    def start(self) -> None:
        """Connect asynchronously and run the network loop (call from a daemon thread)."""
        self.client.on_connect = self._on_connect
        self.client.on_disconnect = self._on_disconnect
        self.client.on_message = self._on_message
        self.client.reconnect_delay_set(min_delay=1, max_delay=30)
        self.client.connect_async(self.host, self.port, keepalive=60)
        self.client.loop_start()
