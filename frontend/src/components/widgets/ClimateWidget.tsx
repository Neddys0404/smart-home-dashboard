import Icon from '../ui/Icon';
import WidgetHeader from '../ui/WidgetHeader';
import type { WidgetContext } from './context';

// Home climate / thermostat widget (mode tabs + target temperature).
export default function ClimateWidget({ ctx }: { ctx: WidgetContext }) {
  const humidity = ctx.sensor.humidity ?? 48;
  return <>{<WidgetHeader icon="temp" title="Home climate" onMenu={ctx.openModal} />}
    <div className="climate-location">Living room <span><i className="status-dot" />{ctx.sensor.temperature !== undefined ? `Sensor: ${ctx.sensor.temperature.toFixed(1)}°C` : 'Comfortable'}</span></div>
    <div className="thermostat"><div className="thermo-inner"><small>INDOOR TEMPERATURE</small><strong>{ctx.climate.target}<sup>°</sup></strong><span>Target temperature</span><div><button aria-label="Lower temperature" onClick={() => ctx.sendClimate({ target: Math.max(16, ctx.climate.target - 1) })}>−</button><span>{ctx.climate.target}°C</span><button aria-label="Raise temperature" onClick={() => ctx.sendClimate({ target: Math.min(30, ctx.climate.target + 1) })}>+</button></div></div></div>
    <div className="climate-bottom"><span><Icon name="drop" size={15} /> {humidity}% humidity</span><span><i className="status-dot" /> Air quality: good</span></div>
    <div className="mode-tabs">{['Auto', 'Cool', 'Heat', 'Off'].map(m => <button className={ctx.climate.mode === m ? 'selected' : ''} key={m} onClick={() => ctx.sendClimate({ mode: m.toLowerCase() })}>{m}</button>)}</div></>;
}
