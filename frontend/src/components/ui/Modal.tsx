import Icon from './Icon';
import { timeAgo } from '../../lib/api';
import type { ActivityItem, Camera, Device } from '../../lib/types';
import { WIDGETS } from '../widgets';

interface ModalProps {
  modal: string;
  onClose: () => void;
  cameras: Camera[];
  cameraId: string;
  saveCameraStream: (id: string, url: string) => void;
  widgets: string[];
  addWidget: (id: string) => void;
  saveScene: (name: string) => void;
  activity: ActivityItem[];
  devices: Device[];
  registerDevice: (mac: string, name: string, room: string, switchNames: string[]) => Promise<boolean>;
}

// All dialog bodies live here. The `modal` string is the dialog key, e.g.
// 'Add a widget', 'Camera settings: <id>', 'Create a scene', 'Activity history'.
export default function Modal({ modal, onClose, cameras, cameraId, saveCameraStream, widgets, addWidget, saveScene, activity }: ModalProps) {
  return <div className="modal-backdrop" onClick={onClose}><section className="modal" role="dialog" aria-modal="true" aria-label={modal.split(':')[0]} onClick={e => e.stopPropagation()}>
    <div className="modal-heading"><h2>{modal.split(':')[0]}</h2><button aria-label="Close dialog" onClick={onClose}>×</button></div>
    {modal === 'Add a widget' ? <><p>Make room for what matters to you.</p>{Object.entries(WIDGETS).map(([id, w]) => <button className="widget-option" key={id} disabled={widgets.includes(id)} onClick={() => { addWidget(id); onClose(); }}>{w.name}<span>{widgets.includes(id) ? 'Added' : '+ Add'}</span></button>)}</>
      : modal.startsWith('Camera settings') ? (() => { const targetId = modal.split(': ')[1] ?? cameraId; return <><p>Point this camera at a browser-compatible MP4/WebM stream (e.g. an RTSP-to-WebRTC proxy or HLS URL).</p><form onSubmit={e => { e.preventDefault(); const url = String(new FormData(e.currentTarget).get('stream') || '').trim(); saveCameraStream(targetId, url); onClose(); }}><label>Live stream URL<input name="stream" type="url" defaultValue={cameras.find(c => c.id === targetId)?.stream_url ?? ''} placeholder="https://your-camera/stream.mp4" /></label><button className="primary">Save stream</button></form></>; })()
      : modal === 'Camera preview' ? <p>Open the camera in a live view from the dashboard widget.</p>
      : modal === 'Create a scene' ? <form onSubmit={e => { e.preventDefault(); const name = String(new FormData(e.currentTarget).get('sceneName') || '').trim(); if (!name) return; saveScene(name); onClose(); }}><p>Save your current light and climate settings as a scene.</p><label>Scene name<input name="sceneName" required placeholder="e.g. Movie night" /></label><button className="primary">Save scene</button></form>
      : modal === 'Notifications' ? <p>You're all caught up. Security events and MQTT messages will appear here.</p>
      : modal === 'Help & support' ? <p>Haven runs fully on your LAN. The backend talks to your MQTT broker; devices publish state under the base topic configured in Settings. Weather comes from Open-Meteo (no API key needed).</p>
      : modal === 'Activity history' ? <div className="activity-list">{activity.map((a, i) => <div className="activity-row" key={i}><span className={`activity-icon ${a.icon}`}><Icon name={a.icon} size={16} /></span><span><b>{a.title}</b><small>{a.sub}</small></span><time>{timeAgo(a.ts)}</time></div>)}</div>
      : <p>Nothing to show here yet.</p>}
  </section></div>;
}
