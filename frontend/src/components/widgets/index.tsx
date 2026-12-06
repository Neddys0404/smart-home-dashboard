// Widget registry: the single source of truth for which widgets exist, what
// feature toggle controls them, and how they render. The "Add a widget" modal
// and the dashboard grid both read from here.
import type { ReactElement } from 'react';
import type { WidgetContext } from './context';
import CctvWidget from './CctvWidget';
import SmartSwitchesWidget from './SmartSwitchesWidget';
import ClimateWidget from './ClimateWidget';
import EnergyWidget from './EnergyWidget';
import ActivityWidget from './ActivityWidget';
import SecurityWidget from './SecurityWidget';

export type WidgetEntry = { name: string; Component: (props: { ctx: WidgetContext }) => ReactElement };

// Maps a widget id to the Settings → Features key that hides it ('' = always on).
export const FEATURE_BY_WIDGET: Record<string, string> = { camera: 'cctv', switches: 'switches', climate: 'climate', energy: 'energy', activity: '', security: 'alarm' };

export const WIDGETS: Record<string, WidgetEntry> = {
  camera: { name: 'Cameras', Component: CctvWidget },
  switches: { name: 'Smart switches', Component: SmartSwitchesWidget },
  climate: { name: 'Home climate', Component: ClimateWidget },
  energy: { name: 'Energy usage', Component: EnergyWidget },
  activity: { name: 'Recent activity', Component: ActivityWidget },
  security: { name: 'Home security', Component: SecurityWidget },
};

export function renderWidget(id: string, ctx: WidgetContext) {
  const entry = WIDGETS[id];
  if (!entry) return null;
  const C = entry.Component;
  return <C ctx={ctx} />;
}
