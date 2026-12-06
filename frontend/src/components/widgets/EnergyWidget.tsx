import WidgetHeader from '../ui/WidgetHeader';
import type { WidgetContext } from './context';

// Energy usage widget (sample data until a power meter topic is wired up).
export default function EnergyWidget({ ctx }: { ctx: WidgetContext }) {
  return <>{<WidgetHeader icon="bolt" title="Energy usage" onMenu={ctx.openModal} right={<select aria-label="Energy period" value={ctx.period} onChange={e => ctx.setPeriod(e.target.value)}><option>Today</option><option>This week</option></select>} />}
    <div className="energy-value">{ctx.period === 'Today' ? '8.6' : '54.2'} <span>kWh</span><small>↘ 12.8% <span>vs. {ctx.period === 'Today' ? 'yesterday' : 'last week'}</span></small></div>
    <div className="chart"><div className="chart-labels"><span>6 kWh</span><span>4 kWh</span><span>2 kWh</span><span>0</span></div><div className="bars">{[18, 13, 10, 9, 12, 24, 44, 62, 45, 35, 39, 56, 70, 83, 66, 53, 43, 59, 76, 63, 48, 31, 23, 15].map((h, i) => <div key={i} style={{ height: `${h}%` }} title={`${i}:00 · ${(h / 15).toFixed(1)} kWh`} className={i > 16 ? 'future' : ''} />)}</div></div>
    <div className="chart-times"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>
    <div className="energy-footer"><span>Estimated cost <b>${ctx.period === 'Today' ? '1.42' : '8.94'}</b></span><span className="muted">Sample data — connect a power meter topic to go live</span></div></>;
}
