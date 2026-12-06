// Owns all backend-driven state: the initial /api/state load, weather polling
// and the live MQTT WebSocket feed. UI-only state stays in App.tsx.

import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { ActivityItem, AlarmState, Camera, ClimateState, Device, Profile, Scene, SensorState, SettingsData, Weather, WsMsg } from '../lib/types';

const WEATHER_INTERVAL_MS = 5 * 60 * 1000; // poll every 5 minutes

export function useHomeData(notify: (text: string) => void) {
  const [settingsData, setSettingsData] = useState<SettingsData | null>(null);
  const [profile, setProfile] = useState<Profile>({ name: 'Alex Lawson', home_name: 'My home', email: '', unit_temperature: 'celsius', theme: 'light' });
  const [devices, setDevices] = useState<Device[]>([]);
  const [climate, setClimate] = useState<ClimateState>({ mode: 'Auto', target: 22 });
  const [sensor, setSensor] = useState<SensorState>({});
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [cameraId, setCameraId] = useState('front-entrance');
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [alarmState, setAlarmState] = useState<AlarmState>('disarmed');
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [weather, setWeather] = useState<Weather>(null);
  const [mqttConnected, setMqttConnected] = useState(false);

  const loadWeather = useCallback(async () => {
    try {
      if (!navigator.geolocation) {
        throw new Error("Geolocation is not supported");
      }

      const position = await new Promise<GeolocationPosition>(
        (resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            resolve,
            reject,
            {
              enableHighAccuracy: false,
              timeout: 10000,
              maximumAge: 300000,
            }
          );
        }
      );

      const { latitude, longitude } = position.coords;

      console.log("Local coordinates:", latitude, longitude);

      const params = new URLSearchParams({
        lat: String(latitude),
        lon: String(longitude),
      });

      const data = await api<NonNullable<Weather>>(
        `/api/weather/summary?${params.toString()}`
      );

      setWeather(data);
    } catch (error) {
      console.error("Failed to get coordinate:", error);

      setWeather(await api<NonNullable<Weather>>('/api/weather/summary'));
    }
  }, []);

  const loadActivity = useCallback(async () => {
    try { setActivity(await api<ActivityItem[]>('/api/activity')); } catch { /* ignore */ }
  }, []);

  // initial state from the backend
  useEffect(() => {
    (async () => {
      try {
        const s = await api<{ settings: SettingsData; profile: Profile; devices: Device[]; cameras: Camera[]; scenes: Scene[] }>('/api/state');
        setSettingsData(s.settings);
        setProfile(s.profile);
        setDevices(s.devices);
        setCameras(s.cameras);
        setScenes(s.scenes);
        if (s.cameras[0]) setCameraId(s.cameras[0].id);
      } catch { notify('Backend unreachable — showing defaults'); }
    })();
    loadActivity();
  }, [notify, loadActivity]);

  // weather polling every 5 minutes
  useEffect(() => {
    loadWeather();
    const id = window.setInterval(loadWeather, WEATHER_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [loadWeather]);

  // websocket: live MQTT state — auto-connects on page load/refresh and
  // keeps retrying with backoff until the backend answers.
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closedByUs = false;
    let attempts = 0;
    function connect() {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${window.location.host}/ws`);
      ws.onmessage = ev => {
        const msg: WsMsg = JSON.parse(ev.data);
        if (msg.type === 'hello') {
          // Backend handshake: authoritative MQTT state for this session.
          attempts = 0;
          setMqttConnected(Boolean(msg.mqtt_connected));
        }
        else if (msg.type === 'mqtt-status') setMqttConnected(Boolean(msg.connected));
        else if (msg.type === 'switch-state') {
          // Full device object from the backend (state, name, online, …).
          const dev = msg as unknown as Device;
          setDevices(ds => ds.some(d => d.id === dev.id) ? ds.map(d => d.id === dev.id ? { ...d, ...dev } : d) : [...ds, dev]);
        } else if (msg.type === 'switch-offline') {
          setDevices(ds => ds.map(d => d.id === msg.id ? { ...d, online: false } : d));
        } else if (msg.type === 'switch-deleted') {
          setDevices(ds => ds.filter(d => d.id !== msg.id));
        } else if (msg.type === 'climate') {
          setClimate(c => ({ mode: (msg.mode as string) ? String(msg.mode).charAt(0).toUpperCase() + String(msg.mode).slice(1) : c.mode, target: typeof msg.target === 'number' ? msg.target : c.target }));
        } else if (msg.type === 'mqtt-message') {
          const topic = String(msg.topic || '');
          const payload = String(msg.payload || '');
          if (topic.includes('/sensors/')) {
            try {
              const data = JSON.parse(payload);
              setSensor(s => ({ ...s, temperature: typeof data.temperature === 'number' ? data.temperature : s.temperature, humidity: typeof data.humidity === 'number' ? data.humidity : s.humidity }));
            } catch { /* non-JSON sensor payload */ }
          } else if (topic.endsWith('/alarm/state')) {
            if (payload === 'armed') setAlarmState('armed');
            else if (payload === 'disarmed') setAlarmState('disarmed');
            else if (payload === 'triggered') notify('⚠ Alarm triggered!');
          }
        }
      };
      ws.onclose = () => {
        if (closedByUs) return;
        const delay = Math.min(15000, 1000 * 2 ** Math.min(attempts, 4));
        attempts += 1;
        window.setTimeout(connect, delay);
      };
    }
    connect();
    return () => { closedByUs = true; ws?.close(); };
  }, [notify]);

  return {
    settingsData, setSettingsData,
    profile, setProfile,
    devices, setDevices,
    climate, setClimate,
    sensor,
    cameras, setCameras, cameraId, setCameraId,
    scenes, setScenes,
    alarmState, setAlarmState,
    activity, loadActivity,
    weather, loadWeather,
    mqttConnected,
  };
}
