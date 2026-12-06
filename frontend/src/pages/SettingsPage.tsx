import { useEffect, useState } from 'react';
import type { Camera, Loc, MqttCfg, SettingsData } from '../lib/types';

const FEATURE_ROWS: [string, string, string][] = [
  ['cctv', 'CCTV / Cameras', 'Live camera feeds and stream URLs'],
  ['switches', 'Smart switches', 'MQTT control of lights and plugs'],
  ['alarm', 'Alarm & security', 'Arm/disarm and motion alerts'],
  ['climate', 'Climate & sensors', 'Thermostat mode/target and environment sensors'],
  ['energy', 'Energy monitoring', 'Power usage chart and cost estimates'],
];

interface SettingsPageProps {
  settingsData: SettingsData | null;
  setFeature: (key: string, enabled: boolean) => void;
  saveMqtt: (cfg: MqttCfg) => void;
  saveLocation: (loc: Loc) => void;
  cameras: Camera[];
  openModal: (modal: string) => void;
  mqttConnected: boolean;
}

// Settings page: feature toggles, MQTT broker, location & weather, cameras.
export default function SettingsPage({ settingsData, setFeature, saveMqtt, saveLocation, cameras, openModal, mqttConnected }: SettingsPageProps) {
  const s = settingsData;

  // Local form state so the broker fields always reflect what was saved
  // (replaced on save, and re-synced whenever the settings object changes).
  const [host, setHost] = useState(s?.mqtt.broker_host ?? '');
  const [port, setPort] = useState(String(s?.mqtt.broker_port ?? 1883));
  const [topic, setTopic] = useState(s?.mqtt.base_topic ?? 'smarthome');
  const [username, setUsername] = useState(s?.mqtt.username ?? '');
  const [password, setPassword] = useState(s?.mqtt.password ?? '');

  useEffect(() => {
    if (!s) return;
    setHost(s.mqtt.broker_host);
    setPort(String(s.mqtt.broker_port));
    setTopic(s.mqtt.base_topic);
    setUsername(s.mqtt.username ?? '');
    setPassword(s.mqtt.password ?? '');
  }, [s]);

  if (!s) return <div className="page"><p>Loading settings…</p></div>;
  return <div className="page">
    <section className="page-heading"><div><div className="eyebrow">SETTINGS</div><h1>Settings</h1><p>Enable features, point the app at your MQTT broker, and set your location.</p></div></section>

    <div className="settings-card">
      <h3>Features</h3>
      {FEATURE_ROWS.map(([key, label, desc]) => <div className="setting-row" key={key}><span><b>{label}</b><small>{desc}</small></span><button className={`toggle ${s.features[key] ? 'on' : ''}`} role="switch" aria-checked={!!s.features[key]} onClick={() => setFeature(key, !s.features[key])}><span /></button></div>)}
    </div>

    <div className="settings-card">
      <h3>MQTT broker</h3>
      <p className="muted-note">Commands are published as plain strings under the base topic. Devices echo state back on matching <code>/state</code> topics.</p>
      <form onSubmit={e => { e.preventDefault(); saveMqtt({ broker_host: host, broker_port: Number(port) || 1883, base_topic: topic, username, password }); }}>
        <label>Broker host<input name="host" value={host} onChange={e => setHost(e.target.value)} required /></label>
        <div className="form-row">
          <label>Port<input name="port" type="number" value={port} onChange={e => setPort(e.target.value)} min={1} max={65535} /></label>
          <label>Base topic<input name="topic" value={topic} onChange={e => setTopic(e.target.value)} placeholder="smarthome" /></label>
        </div>
        <div className="form-row">
          <label>Username<input name="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="(blank if broker is not protected)" autoComplete="off" /></label>
          <label>Password<input name="password" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" /></label>
        </div>
        <button className="primary">Save & reconnect</button>
      </form>
      <p className="muted-note"><span className={`status-pill ${mqttConnected ? 'ok' : 'bad'}`} />{mqttConnected ? `Connected to ${s.mqtt.broker_host}:${s.mqtt.broker_port}` : `Not connected — will keep retrying ${s.mqtt.broker_host}:${s.mqtt.broker_port} automatically`}</p>
    </div>

    <div className="settings-card">
      <h3>Location & weather</h3>
      <p className="muted-note">Weather is fetched from Open-Meteo every 5 minutes for this location.</p>
      <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); saveLocation({ latitude: Number(f.get('lat')), longitude: Number(f.get('lon')), label: String(f.get('label')) }); }}>
        <div className="form-row">
          <label>Latitude<input name="lat" type="number" step="0.0001" defaultValue={s.location.latitude} required /></label>
          <label>Longitude<input name="lon" type="number" step="0.0001" defaultValue={s.location.longitude} required /></label>
        </div>
        <label>Display label<input name="label" defaultValue={s.location.label} placeholder="City, Country" /></label>
        <button className="primary">Save location</button>
      </form>
    </div>

    <div className="settings-card">
      <h3>Cameras</h3>
      {cameras.map(c => <div className="setting-row" key={c.id}><span><b>{c.name}</b><small>{c.stream_url || 'No stream URL set'}</small></span><button className="outline-button" onClick={() => openModal(`Camera settings: ${c.id}`)}>Edit</button></div>)}
    </div>
  </div>;
}
