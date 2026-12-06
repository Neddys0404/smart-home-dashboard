import type { ReactNode } from 'react';
import Icon from './Icon';

// Shared widget title bar. Without a `right` slot it renders the "···" menu
// button that opens the matching modal (same behaviour as before the split).
export default function WidgetHeader({ icon, title, right, onMenu }: { icon: string; title: string; right?: ReactNode; onMenu?: (title: string) => void }) {
  return <div className="widget-heading"><span><Icon name={icon} size={18} />{title}</span>{right || <button className="dots" onClick={() => onMenu?.(title)}>···</button>}</div>;
}
