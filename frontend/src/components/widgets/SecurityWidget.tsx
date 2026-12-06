import Icon from '../ui/Icon';
import WidgetHeader from '../ui/WidgetHeader';
import type { WidgetContext } from './context';

// Home security / alarm widget.
export default function SecurityWidget({ ctx }: { ctx: WidgetContext }) {
  return <>{<WidgetHeader icon="lock" title="Home security" onMenu={ctx.openModal} />}
    <div className="extra-security"><Icon name="shield" size={48} /><h3>{ctx.alarmState === 'armed' ? 'Your home is protected' : 'Alarm disarmed'}</h3><p>All doors locked. No alerts.</p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
        <button className="primary" onClick={() => ctx.setAlarm('arm')}>Arm</button>
        <button className="outline-button" onClick={() => ctx.setAlarm('disarm')}>Disarm</button>
      </div></div></>;
}
