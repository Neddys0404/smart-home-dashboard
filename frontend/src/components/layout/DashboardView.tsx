import Icon from '../ui/Icon';
import WeatherWidget from '../widgets/WeatherWidget';
import { renderWidget } from '../widgets';
import type { WidgetContext } from '../widgets/context';
import type { AlarmState, Device, Profile, Scene, SettingsData, Weather } from '../../lib/types';

const BUILTIN_SCENES: [string, string][] = [['home', 'Home'], ['sun', 'Away'], ['clock', 'Good night']];

// The dashboard view (Overview / Devices / Security / Energy / Automations tabs):
// page heading, weather banner, quick scenes strip and the draggable widget grid.
interface DashboardViewProps {
  tab: string;
  profile: Profile;
  weather: Weather;
  scene: string;
  setScene: (scene: string) => void;
  scenes: Scene[];
  alarmState: AlarmState;
  activateScene: (name: string, switches?: boolean[]) => void;
  deleteScene: (name: string) => void;
  openModal: (modal: string) => void;
  room: string;
  setRoom: (room: string) => void;
  devices: Device[];
  editing: boolean;
  setEditing: (editing: boolean) => void;
  shown: string[];
  wide: Record<string, boolean>;
  toggleWide: (id: string) => void;
  dragged: string;
  setDragged: (id: string) => void;
  reorderWidgets: (draggedId: string, targetId: string) => void;
  mqttConnected: boolean;
  settingsData: SettingsData | null;
  widgetCtx: WidgetContext;
}

export default function DashboardView(props: DashboardViewProps) {
  const { tab, profile, weather, scene, setScene, scenes, alarmState, activateScene, deleteScene, openModal, room, setRoom, devices, editing, setEditing, shown, wide, toggleWide, dragged, setDragged, reorderWidgets, mqttConnected, settingsData, widgetCtx } = props;
  return <main>
    <section className="page-heading"><div><div className="eyebrow">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()}</div><h1>{tab === 'Overview' ? 'A little more connected.' : tab}</h1><p>{tab === 'Overview' ? `Welcome home, ${profile.name.split(' ')[0]}. Everything is just the way you like it.` : `Keep an eye on your home's ${tab.toLowerCase()}, all in one place.`}</p></div>
      <button className={`outline-button ${editing ? 'editing' : ''}`} onClick={() => setEditing(!editing)}><Icon name={editing ? 'grid' : 'edit'} size={16} />{editing ? 'Done editing' : 'Customize'}</button></section>

    {weather && <WeatherWidget weather={weather} />}

    <section className="scenes"><span className="section-mini">Quick scenes</span>{BUILTIN_SCENES.map(([icon, text]) => <button key={text} className={scene === text ? 'scene-active' : ''} onClick={() => { setScene(text); activateScene(text, text !== 'Home' ? devices.map(() => false) : [true, false, true, false]); }}><Icon name={icon} size={16} />{text}{scene === text && <i />}</button>)}
      {scenes.map(s => <span key={s.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><button className={scene === s.name ? 'scene-active' : ''} onClick={() => { setScene(s.name); activateScene(s.name); }}><Icon name="bulb" size={16} />{s.name}</button><button aria-label={`Delete ${s.name}`} style={{ border: 0, background: 'transparent', color: '#a5adb2', cursor: 'pointer', fontSize: 14 }} onClick={() => deleteScene(s.name)}>×</button></span>)}
      <button className="add-scene" onClick={() => openModal('Create a scene')}><Icon name="plus" size={16} />Create scene</button>
      <span className="scenes-status"><Icon name="shield" size={15} />{alarmState === 'armed' ? 'Alarm armed' : 'Your home is in good hands'}</span></section>

    <section className="widgets-section"><div className="widgets-toolbar"><div><h2>Your home at a glance</h2><span className="widget-count">{shown.length} widgets</span></div>
      <div className="toolbar-actions"><select aria-label="Filter by room" value={room} onChange={e => setRoom(e.target.value)}>{['All rooms', ...Array.from(new Set(devices.map(d => d.room)))].map(r => <option key={r}>{r}</option>)}</select>
        <button className="outline-button" onClick={() => openModal('Add a widget')}><Icon name="plus" size={16} />Add widget</button></div></div>
      {editing && <div className="edit-hint">Drag a widget by its handle to reorder. Click the corner handle to make it full width.</div>}
      <div className="widget-grid">{shown.map(id => <article key={id} className={`widget widget-${id} ${wide[id] ? 'wide-widget' : ''} ${editing ? 'editable' : ''} ${dragged === id ? 'dragging' : ''}`} onDragOver={e => e.preventDefault()} onDrop={() => { reorderWidgets(dragged, id); setDragged(''); }}>
        {editing && <div className="drag-strip" draggable onDragStart={() => setDragged(id)} onDragEnd={() => setDragged('')}>◨ {id}</div>}
        {renderWidget(id, widgetCtx)}
        {editing && <button className="resize-handle" title={wide[id] ? 'Make narrow' : 'Make full width'} onClick={() => toggleWide(id)}>◢</button>}
      </article>)}</div></section>

    <footer className="page-footer"><span><i className={`status-dot ${mqttConnected ? '' : 'bad'}`} />{mqttConnected ? 'Everything in sync' : 'MQTT broker offline'} <span>· {settingsData?.mqtt.base_topic ?? 'smarthome'} @ {settingsData?.mqtt.broker_host ?? 'localhost'}</span></span><span>Made for a more comfortable home.</span></footer>
  </main>;
}
