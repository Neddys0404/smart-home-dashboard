// Haven — frontend backbone.
// Owns UI state and backend actions, wires data from useHomeData into the
// widget context, and composes layout + widgets + pages.

import { useCallback, useRef, useState } from 'react';
import { api } from './lib/api';
import type { Device, Loc, MqttCfg, Profile, Scene } from './lib/types';
import { useHomeData } from './hooks/useHomeData';
import Sidebar from './components/layout/Sidebar';
import Topbar from './components/layout/Topbar';
import DashboardView from './components/layout/DashboardView';
import Toast from './components/ui/Toast';
import Modal from './components/ui/Modal';
import DeviceAssignmentModal from './components/ui/DeviceAssignmentModal';
import SettingsPage from './pages/SettingsPage';
import ProfilePage from './pages/ProfilePage';
import { FEATURE_BY_WIDGET } from './components/widgets';
import type { WidgetContext } from './components/widgets/context';

type View = 'dashboard' | 'settings' | 'profile';

export default function App() {
  // ---- UI state (not backed by the server) ----
  const [view, setView] = useState<View>('dashboard');
  const [tab, setTab] = useState('Overview');
  const [room, setRoom] = useState('All rooms');
  const [widgets, setWidgets] = useState<string[]>(['camera', 'switches', 'climate', 'energy', 'activity']);
  const [editing, setEditing] = useState(false);
  const [dragged, setDragged] = useState('');
  const [wide, setWide] = useState<Record<string, boolean>>({});
  const [scene, setScene] = useState('Home');
  const [paused, setPaused] = useState(false);
  const [modal, setModal] = useState('');
  const [assignmentDeviceId, setAssignmentDeviceId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [period, setPeriod] = useState('Today');

  const noticeTimer = useRef<number | undefined>(undefined);
  const notify = useCallback((text: string) => {
    setNotice(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3500);
  }, []);

  // ---- backend-driven state (initial load, weather polling, live websocket) ----
  const home = useHomeData(notify);
  const { settingsData, setSettingsData, profile, setProfile, devices, setDevices, climate, setClimate, sensor, cameras, setCameras, cameraId, setCameraId, scenes, setScenes, alarmState, setAlarmState, activity, loadActivity, weather, loadWeather, mqttConnected } = home;

  const features = settingsData?.features ?? {};
  const featureOn = (key: string) => features[key] !== false; // default on until loaded
  const initials = profile.name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'AL';

  // ---- actions ----
  async function setDeviceSwitches(id: string, states: boolean[]) {
    const dev = devices.find(d => d.id === id);
    if (!dev) return;
    setDevices(ds => ds.map(d => d.id === id ? { ...d, states } : d)); // optimistic
    try {
      await api(`/api/devices/${id}/switches`, { method: 'POST', body: JSON.stringify({ states }) });
      loadActivity();
    } catch (e) {
      setDevices(ds => ds.map(d => d.id === id ? { ...d, states: dev.states } : d)); // revert
      notify(`MQTT error: ${String(e)}`);
    }
  }

  async function batchSwitches(action: 'all_on' | 'all_off') {
    // Server applies one full-state command per device.
    try {
      await api('/api/devices/batch', { method: 'POST', body: JSON.stringify({ action }) });
      loadActivity();
    } catch (e) {
      notify(`MQTT error: ${String(e)}`);
    }
  }


  async function deleteDevice(id: string): Promise<boolean> {
    const dev = devices.find(d => d.id === id);
    if (!dev) return false;
    const label = dev.name || 'Unassigned';
    if (!window.confirm(`Delete device '${label}' (${id})?`)) return false;
    try {
      await api(`/api/devices/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setDevices(ds => ds.filter(d => d.id !== id));
      notify(`Device '${label}' deleted`);
      void loadActivity();
      return true;
    } catch (e) {
      console.error('Device deletion failed:', e);
      notify(`Deletion failed: ${String(e)}`);
      return false;
    }
  }

  async function registerDevice(
    mac: string,
    name: string,
    room: string,
    switchNames: string[]
  ): Promise<boolean> {
    try {
      const dev = await api<Device>(
        `/api/devices/${encodeURIComponent(mac)}/register`,
        {
          method: 'POST',
          body: JSON.stringify({
            name,
            room,
            switch_names: switchNames,
          }),
        }
      );

      setDevices(ds => {
        const exists = ds.some(d => d.id === dev.id);

        return exists
          ? ds.map(d => d.id === dev.id ? { ...d, ...dev } : d)
          : [...ds, dev];
      });

      notify(`Device '${name}' registered successfully`);
      void loadActivity();

      return true;
    } catch (e) {
      console.error('Device registration failed:', e);
      notify(`Registration failed: ${String(e)}`);
      return false;
    }
  }

  async function sendClimate(patch: { mode?: string; target?: number }) {
    const optimistic = { mode: patch.mode !== undefined ? (patch.mode.charAt(0).toUpperCase() + patch.mode.slice(1)) : climate.mode, target: patch.target ?? climate.target };
    setClimate(optimistic);
    try {
      await api('/api/climate', { method: 'POST', body: JSON.stringify(patch) });
      loadActivity();
    } catch (e) {
      notify(`MQTT error: ${String(e)}`);
    }
  }

  async function setFeature(key: string, enabled: boolean) {
    if (!settingsData) return;
    const next = { ...settingsData, features: { ...settingsData.features, [key]: enabled } };
    setSettingsData(next); // optimistic
    try {
      await api(`/api/settings/features/${key}`, { method: 'PUT', body: JSON.stringify({ feature: key, enabled }) });
      notify(`${key.charAt(0).toUpperCase() + key.slice(1)} ${enabled ? 'enabled' : 'disabled'}`);
    } catch (e) {
      setSettingsData(settingsData);
      notify(`Error: ${String(e)}`);
    }
  }

  async function saveMqtt(cfg: MqttCfg) {
    if (!settingsData) return;
    const next = { ...settingsData, mqtt: cfg };
    setSettingsData(next);
    try {
      await api('/api/settings/mqtt', { method: 'PUT', body: JSON.stringify(cfg) });
      notify('MQTT settings saved — reconnecting broker…');
    } catch (e) {
      setSettingsData(settingsData);
      notify(`Error: ${String(e)}`);
    }
  }

  async function saveLocation(loc: Loc) {
    if (!settingsData) return;
    const next = { ...settingsData, location: loc };
    setSettingsData(next);
    try {
      await api('/api/settings/location', { method: 'PUT', body: JSON.stringify(loc) });
      notify('Location saved — refreshing weather…');
      loadWeather();
    } catch (e) {
      setSettingsData(settingsData);
      notify(`Error: ${String(e)}`);
    }
  }

  async function saveProfile(p: Profile) {
    setProfile(p);
    try {
      await api('/api/profile', { method: 'PUT', body: JSON.stringify(p) });
      notify('Profile saved');
    } catch (e) {
      notify(`Error: ${String(e)}`);
    }
  }

  async function saveScene(name: string) {
    const entry: Scene = { name, switches: devices.filter(d => d.registered && d.gang_count > 0).map(d => ({ id: d.id, states: [...d.states] })), climate_mode: climate.mode.toLowerCase(), climate_target: climate.target };
    try {
      await api('/api/scenes', { method: 'POST', body: JSON.stringify(entry) });
      setScenes(s => [...s.filter(x => x.name !== name), entry]);
      notify(`Scene '${name}' saved`);
    } catch (e) {
      notify(`Error: ${String(e)}`);
    }
  }

  async function deleteScene(name: string) {
    try {
      await api(`/api/scenes/${encodeURIComponent(name)}`, { method: 'DELETE' });
      setScenes(s => s.filter(x => x.name !== name));
    } catch (e) {
      notify(`Error: ${String(e)}`);
    }
  }

  async function activateScene(name: string) {
    // Built-in + custom scenes are both applied server-side, which guarantees
    // exactly ONE full-state command per device (never one per switch).
    try {
      if (['Home', 'Away', 'Good night'].includes(name)) {
        await api(`/api/scenes/builtin/${encodeURIComponent(name)}/activate`, { method: 'POST' });
      } else {
        await api(`/api/scenes/${encodeURIComponent(name)}/activate`, { method: 'POST' });
      }
      notify(`'${name}' scene activated`);
      loadActivity();
    } catch (e) {
      notify(`MQTT error: ${String(e)}`);
    }
  }

  async function setAlarm(action: 'arm' | 'disarm') {
    try {
      await api(`/api/alarm/${action}`, { method: 'POST' });
      setAlarmState(action === 'arm' ? 'armed' : 'disarmed');
      notify(`Alarm ${action}ed`);
      loadActivity();
    } catch (e) {
      notify(`MQTT error: ${String(e)}`);
    }
  }

  async function saveCameraStream(id: string, url: string) {
    setCameras(cs => cs.map(c => c.id === id ? { ...c, stream_url: url } : c));
    try {
      await api(`/api/cameras/${id}/stream`, { method: 'PUT', body: JSON.stringify({ stream_url: url }) });
      notify('Stream URL saved');
    } catch (e) {
      notify(`Error: ${String(e)}`);
    }
  }

  function reorderWidgets(draggedId: string, targetId: string) {
    if (!draggedId || draggedId === targetId) return;
    const next = [...widgets];
    const a = next.indexOf(draggedId);
    const b = next.indexOf(targetId);
    next.splice(a, 1);
    next.splice(b, 0, draggedId);
    setWidgets(next);
  }

  // ---- widget wiring (one context object handed to every visible widget) ----
  const widgetCtx: WidgetContext = {
    devices, cameras, cameraId, setCameraId, paused, setPaused,
    climate, sensor, sendClimate, period, setPeriod,
    activity, alarmState, mqttConnected, room,
    setDeviceSwitches, batchSwitches, registerDevice, deleteDevice, setAlarm, notify, openModal: (m: string) => setModal(m), assignDevice: (id: string) => setAssignmentDeviceId(id),
  };

  const visibleWidgets = widgets.filter(id => featureOn(FEATURE_BY_WIDGET[id] ?? ''));
  const shown = view === 'dashboard' ? visibleWidgets.filter(id => tab === 'Overview' || (tab === 'Devices' ? ['switches', 'climate'].includes(id) : tab === 'Security' ? ['camera', 'security', 'activity'].includes(id) : tab === 'Energy' ? id === 'energy' : id === 'activity')) : [];

  // ---- render ----
  return <div className="app-shell">
    <Sidebar view={view} tab={tab} onNavigateTab={(t: string) => { setView('dashboard'); setTab(t); }} onViewChange={setView} profile={profile} initials={initials} locationLabel={settingsData?.location.label ?? '…'} deviceCount={devices.length} mqttConnected={mqttConnected} />
    <div className="main-shell">
      <Topbar view={view} tab={tab} homeName={profile.home_name} initials={initials} mqttConnected={mqttConnected} onOpenNotifications={() => setModal('Notifications')} onProfileClick={() => setView('profile')} />

      {view === 'dashboard' && <DashboardView tab={tab} profile={profile} weather={weather} scene={scene} setScene={setScene} scenes={scenes} alarmState={alarmState} activateScene={activateScene} deleteScene={deleteScene} openModal={setModal} room={room} setRoom={setRoom} devices={devices} editing={editing} setEditing={setEditing} shown={shown} wide={wide} toggleWide={(id: string) => setWide({ ...wide, [id]: !wide[id] })} dragged={dragged} setDragged={setDragged} reorderWidgets={reorderWidgets} mqttConnected={mqttConnected} settingsData={settingsData} widgetCtx={widgetCtx} />}
      {view === 'settings' && <SettingsPage settingsData={settingsData} setFeature={setFeature} saveMqtt={saveMqtt} saveLocation={saveLocation} cameras={cameras} openModal={setModal} mqttConnected={mqttConnected} />}
      {view === 'profile' && <ProfilePage profile={profile} initials={initials} saveProfile={saveProfile} />}
    </div>

    {notice && <Toast text={notice} />}

    {modal && <Modal modal={modal} onClose={() => setModal('')} cameras={cameras} cameraId={cameraId} saveCameraStream={saveCameraStream} widgets={widgets} addWidget={(id: string) => setWidgets([...widgets, id])} saveScene={saveScene} activity={activity} devices={devices} registerDevice={registerDevice} />}
    {assignmentDeviceId && (() => {
      const device = devices.find(d => d.id === assignmentDeviceId);

      if (!device) return null;

      return (
        <DeviceAssignmentModal
          key={device.id}
          device={device}
          onClose={() => setAssignmentDeviceId(null)}
          onSave={registerDevice}
        />
      );
    })()}
  </div>;
}
