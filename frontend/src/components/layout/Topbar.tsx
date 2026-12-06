import Icon from '../ui/Icon';

interface TopbarProps {
  view: 'dashboard' | 'settings' | 'profile';
  tab: string;
  homeName: string;
  initials: string;
  mqttConnected: boolean;
  onOpenNotifications: () => void;
  onProfileClick: () => void;
}

export default function Topbar({ view, tab, homeName, initials, mqttConnected, onOpenNotifications, onProfileClick }: TopbarProps) {
  return <header className="topbar"><div><span className="breadcrumb">{homeName}</span><span className="slash">/</span><b>{view === 'dashboard' ? tab : view.charAt(0).toUpperCase() + view.slice(1)}</b></div>
    <div className="topbar-right"><span><i className={`status-dot ${mqttConnected ? '' : 'bad'}`} />{mqttConnected ? 'Home online' : 'Home offline'}</span><div className="header-divider" /><button className="notification" aria-label="Notifications" onClick={onOpenNotifications}><Icon name="bell" /><i /></button><div className={`avatar small ${view === 'profile' ? 'nav-active' : ''}`} onClick={onProfileClick}>{initials}</div></div>
  </header>;
}
