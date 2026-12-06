
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Device } from '../../lib/types';

interface Props {
  device: Device;
  onClose: () => void;
  onSave: (
    id: string,
    name: string,
    room: string,
    switchNames: string[]
  ) => Promise<boolean>;
}

export default function DeviceAssignmentModal({
  device,
  onClose,
  onSave,
}: Props) {
  const gangCount = Math.max(
    0,
    Math.min(4, Number(device.gang_count) || 0)
  );

  const [name, setName] = useState(device.name || '');
  const [room, setRoom] = useState(
    device.room === 'Unassigned' ? '' : device.room || ''
  );

  const [switchNames, setSwitchNames] = useState<string[]>(
    Array.from(
      { length: gangCount },
      (_, i) => device.switch_names?.[i] || `Switch ${i + 1}`
    )
  );

  const [saving, setSaving] = useState(false);

  function updateSwitchName(index: number, value: string) {
    setSwitchNames(previous =>
      previous.map((item, i) => i === index ? value : item)
    );
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (saving || gangCount === 0) return;

    const cleanName = name.trim();
    const cleanRoom = room.trim() || 'Unassigned';
    const cleanSwitchNames = switchNames.map(
      (s, i) => s.trim() || `Switch ${i + 1}`
    );

    if (!cleanName) return;

    setSaving(true);

    try {
      const success = await onSave(
        device.id,
        cleanName,
        cleanRoom,
        cleanSwitchNames
      );

      if (success) {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={e => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        className="modal device-assignment-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="assignment-title"
      >
        <div className="modal-heading">
          <h2 id="assignment-title">
            {device.registered ? 'Edit smart switch' : 'Assign smart switch'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="assignment-info">
          <div>
            <small>Device ID</small>
            <strong>{device.id}</strong>
          </div>

          <div>
            <small>Configuration</small>
            <strong>{gangCount}-gang</strong>
          </div>

          <div>
            <small>Status</small>
            <strong>
              {device.online ? 'Online' : 'Offline'}
            </strong>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <label>
            Device name
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Kitchen wall switch"
              maxLength={80}
              required
              disabled={saving}
            />
          </label>

          <label>
            Room
            <input
              value={room}
              onChange={e => setRoom(e.target.value)}
              placeholder="e.g. Kitchen"
              maxLength={80}
              disabled={saving}
            />
          </label>

          <div className="assignment-section-title">
            Individual switch names
          </div>

          {Array.from({ length: gangCount }, (_, i) => (
            <label key={i}>
              Switch {i + 1}
              <input
                value={switchNames[i] ?? ''}
                onChange={e => updateSwitchName(i, e.target.value)}
                placeholder={`Switch ${i + 1}`}
                maxLength={80}
                disabled={saving}
              />
            </label>
          ))}

          {gangCount === 0 && (
            <p>
              This device has not reported a valid gang count.
              Wait for a heartbeat before assigning it.
            </p>
          )}

          <div className="assignment-actions">
            <button
              type="button"
              className="outline-button"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="primary"
              disabled={saving || !name.trim() || gangCount === 0}
            >
              {saving ? 'Saving...' : 'Save device'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
