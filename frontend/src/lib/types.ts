// Shared domain types for the Haven dashboard frontend.

// Auto-detected multi-gang wall switch. `id` is the MAC from its status topic.
// `states[i]` / `switch_names[i]` = individual gang i (index 0 = LSB = rightmost status bit).
export type Device = { id: string; name: string | null; room: string; type: string; gang_count: number; states: boolean[]; switch_names: string[]; online: boolean; registered: boolean };
export type Camera = { id: string; name: string; stream_url: string };
export type SceneSwitchState = { id: string; states: boolean[] };
export type Scene = { name: string; switches?: SceneSwitchState[]; climate_mode?: string | null; climate_target?: number | null };
export type Profile = { name: string; home_name: string; email: string; unit_temperature: string; theme: string };
export type MqttCfg = { broker_host: string; broker_port: number; base_topic: string; username: string; password: string };
export type Loc = { latitude: number; longitude: number; label: string };
export type SettingsData = { features: Record<string, boolean>; mqtt: MqttCfg; location: Loc; weather_interval_seconds: number };
export type Weather = {
  location: string; temperature: number | null; feels_like: number | null; humidity: number | null;
  wind_speed: number | null; description: string; icon: string; high: number | null; low: number | null;
  precipitation_probability: number | null; updated_at: string | null;
} | null;
export type ActivityItem = { icon: string; title: string; sub: string; ts: number };
export type WsMsg = { type: string; [key: string]: unknown };
export type ClimateState = { mode: string; target: number };
export type SensorState = { temperature?: number; humidity?: number };
export type AlarmState = 'armed' | 'disarmed';
