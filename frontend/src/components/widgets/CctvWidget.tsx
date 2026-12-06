import Icon from '../ui/Icon';
import WidgetHeader from '../ui/WidgetHeader';
import type { WidgetContext } from './context';

const photo = 'https://images.unsplash.com/photo-1583270423828-7af6195c4928?auto=format&fit=crop&w=1200&q=85';

// CCTV / live camera feed widget (streams from the URL configured in Settings).
export default function CctvWidget({ ctx }: { ctx: WidgetContext }) {
  const cam = ctx.cameras.find(c => c.id === ctx.cameraId) ?? ctx.cameras[0];
  return <>{<WidgetHeader icon="camera" title="Cameras" onMenu={ctx.openModal} right={<select aria-label="Camera" value={ctx.cameraId} onChange={e => ctx.setCameraId(e.target.value)}>{ctx.cameras.map(c => <option key={c.id}>{c.id}</option>)}</select>} />}
    {cam?.stream_url ? <div className="camera-view"><video src={cam.stream_url} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={() => ctx.notify('Unable to load stream')} /><div className="camera-top"><span className="live"><i />{ctx.paused ? 'PAUSED' : 'LIVE'}</span><span>STREAM</span></div><div className="camera-bottom"><span><b>{cam.name}</b><small>CAM · Live feed</small></span><button aria-label="Edit stream" onClick={() => ctx.openModal(`Camera settings: ${cam.id}`)}>⛶</button></div></div>
      : <div className="camera-view" style={{ backgroundImage: `url(${photo})`, backgroundPosition: ctx.cameraId === 'front-entrance' ? 'center 54%' : 'center 80%' }}><div className="camera-top"><span className="live"><i />{ctx.paused ? 'PAUSED' : 'NO STREAM CONFIGURED'}</span><span>HD · 1080p</span></div><div className="camera-bottom"><span><b>{cam?.name ?? 'Camera'}</b><small>CAM 01 · Set a stream URL in Settings</small></span><button aria-label="Edit stream" onClick={() => ctx.openModal('Camera settings')}>⛶</button></div><button className="camera-play" onClick={() => ctx.setPaused(!ctx.paused)} aria-label={ctx.paused ? 'Play preview' : 'Pause preview'}>{ctx.paused ? '▶' : 'Ⅱ'}</button></div>}
    <div className="camera-footer"><span><i className="status-dot" />Camera {cam?.stream_url ? 'online' : 'offline'} <span className="muted">{cam?.stream_url ? '' : '· Add stream in Settings → Cameras'}</span></span><button onClick={() => ctx.openModal('Camera settings')}>View cameras <Icon name="chevron" size={14} /></button></div></>;
}
