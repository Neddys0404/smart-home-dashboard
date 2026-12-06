import Icon from '../ui/Icon';
import WidgetHeader from '../ui/WidgetHeader';
import { timeAgo } from '../../lib/api';
import type { WidgetContext } from './context';

// Recent activity feed widget.
export default function ActivityWidget({ ctx }: { ctx: WidgetContext }) {
  return <>{<WidgetHeader icon="clock" title="Recent activity" onMenu={ctx.openModal} />}
    <div className="activity-list">{ctx.activity.length === 0 && <div className="activity-row"><span className="activity-icon clock"><Icon name="clock" size={16} /></span><span><b>No activity yet</b><small>Actions will appear here</small></span></div>}{ctx.activity.slice(0, 8).map((a, i) => <div className="activity-row" key={`${a.ts}-${i}`}><span className={`activity-icon ${a.icon}`}><Icon name={a.icon} size={16} /></span><span><b>{a.title}</b><small>{a.sub}</small></span><time>{timeAgo(a.ts)}</time></div>)}</div>
    <button className="activity-all" onClick={() => ctx.openModal('Activity history')}>View all activity <Icon name="chevron" size={14} /></button></>;
}
