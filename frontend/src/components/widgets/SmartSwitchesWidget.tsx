
import Icon from '../ui/Icon';
import WidgetHeader from '../ui/WidgetHeader';
import type { Device } from '../../lib/types';
import type { WidgetContext } from './context';

// Smart switches widget. Devices are auto-detected from MQTT heartbeats
// ({base}/indoor/switches/{mac}/status); each device is a 1-4 gang wall switch.
// Every action sends exactly ONE full-state command per device.
export default function SmartSwitchesWidget({ ctx }: { ctx: WidgetContext }) {
  const inRoom = (d: Device) =>
    ctx.room === 'All rooms' || d.room === ctx.room;

  // Normalize incoming device states to the configured gang count.
  // Missing switch states are treated as OFF.
  const getStates = (d: Device): boolean[] => {
    const count = Math.max(1, Math.min(4, Number(d.gang_count) || 1));
    const raw = Array.isArray(d.states) ? d.states : [];

    return Array.from(
      { length: count },
      (_, i) => raw[i] === true
    );
  };

  const getSwitchNames = (d: Device): string[] =>
    Array.isArray(d.switch_names) ? d.switch_names : [];

  const devices = Array.isArray(ctx.devices) ? ctx.devices : [];

  const shown = devices.filter(inRoom);
  const pending = shown.filter(d => !d.registered);
  const named = shown.filter(d => d.registered);

  const onCount = devices.reduce(
    (n, d) => n + getStates(d).filter(Boolean).length,
    0
  );

  function flipGang(d: Device, i: number) {
    if (!d.registered || !d.online) return;

    const states = getStates(d);

    if (i < 0 || i >= states.length) return;

    states[i] = !states[i];

    void ctx.setDeviceSwitches(d.id, states);
  }

  return (
    <>
      <WidgetHeader
        icon="power"
        title="Smart switches"
        onMenu={ctx.openModal}
        right={<span className="tag">{onCount} on</span>}
      />

      <div className="switch-list">
        {pending.map(d => (
          <div className="switch-row pending-row" key={d.id}>
            <span className="device-icon">
              <Icon name="bolt" />
            </span>

            <span className="device-label">
              <b>{d.id}</b>
              <small>
                Unassigned · {d.gang_count}-gang{' '}
                <span>· {d.online ? 'online' : 'offline'}</span>
              </small>
            </span>

            <span className="row-actions">
              <button
                type="button"
                className="delete-button"
                title={`Delete device ${d.id}`}
                onClick={() => void ctx.deleteDevice(d.id)}
              >
                Delete
              </button>

              <button
                type="button"
                className="assign-button"
                onClick={() => ctx.assignDevice(d.id)}
              >
                Assign
              </button>
            </span>
          </div>
        ))}

        {named.map(d => {
          const states = getStates(d);
          const switchNames = getSwitchNames(d);

          return (
            <div className="device-group" key={d.id}>
              <div className="device-group-head">
                <span
                  className={`status-dot ${d.online ? '' : 'bad'}`}
                />
                <b>{d.name}</b>
                <small>
                  {d.room} · {d.gang_count}-gang
                </small>

                <button
                  type="button"
                  className="delete-button"
                  title={`Delete device ${d.id}`}
                  onClick={() => void ctx.deleteDevice(d.id)}
                >
                  Delete
                </button>
              </div>

              {states.map((on, i) => {
                const switchName =
                  switchNames[i] || `Switch ${i + 1}`;

                return (
                  <div className="switch-row" key={i}>
                    <span
                      className={`device-icon small ${on ? 'active' : ''}`}
                    >
                      <Icon name="bulb" size={16} />
                    </span>

                    <span className="device-label">
                      <b>{switchName}</b>
                      <small>{on ? 'On' : 'Off'}</small>
                    </span>

                    <button
                      className={`toggle ${on ? 'on' : ''}`}
                      role="switch"
                      aria-checked={on}
                      aria-label={switchName}
                      disabled={!d.online}
                      onClick={() => flipGang(d, i)}
                    >
                      <span />
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="widget-footer">
        <span>
          <i className="status-dot" />
          {ctx.mqttConnected
            ? 'Live via MQTT'
            : 'MQTT offline — commands queued locally'}
        </span>

        <button
          onClick={() => {
            void ctx.batchSwitches('all_off');
            ctx.notify('Turning all switches off…');
          }}
        >
          Turn all off
        </button>
      </div>
    </>
  );
}
