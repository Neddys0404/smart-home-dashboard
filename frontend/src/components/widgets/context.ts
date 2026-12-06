// The bundle of data + actions a dashboard widget may need. App builds one
// instance per render and hands it to whatever widgets are visible.
import type { ActivityItem, AlarmState, Camera, ClimateState, Device, SensorState } from '../../lib/types';

export interface WidgetContext {
  devices: Device[];
  cameras: Camera[];
  cameraId: string;
  setCameraId: (id: string) => void;
  paused: boolean;
  setPaused: (value: boolean) => void;
  climate: ClimateState;
  sensor: SensorState;
  sendClimate: (patch: { mode?: string; target?: number }) => void;
  period: string;
  setPeriod: (period: string) => void;
  activity: ActivityItem[];
  alarmState: AlarmState;
  mqttConnected: boolean;
  room: string;
  setDeviceSwitches: (id: string, states: boolean[]) => void;
  batchSwitches: (action: 'all_on' | 'all_off') => Promise<void>;
  registerDevice: (mac: string, name: string, room: string, switchNames: string[]) => void;
  deleteDevice: (id: string) => Promise<boolean>;
  setAlarm: (action: 'arm' | 'disarm') => void;
  notify: (text: string) => void;
  openModal: (modal: string) => void;
  assignDevice: (id: string) => void;
}
