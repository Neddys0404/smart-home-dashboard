import Icon from '../ui/Icon';
import type { Profile } from '../../lib/types';

const NAV: [string, string][] = [['grid', 'Overview'], ['bulb', 'Devices'], ['shield', 'Security'], ['bolt', 'Energy'], ['clock', 'Automations']];

interface SidebarProps {
  view: 'dashboard' | 'settings' | 'profile';
  tab: string;
  onNavigateTab: (tab: string) => void;
  onViewChange: (view: 'dashboard' | 'settings' | 'profile') => void;
  profile: Profile;
  initials: string;
  locationLabel: string;
  deviceCount: number;
  mqttConnected: boolean;
}

export default function Sidebar({ view, tab, onNavigateTab, onViewChange, profile, initials, locationLabel, deviceCount, mqttConnected }: SidebarProps) {
  return <aside className="sidebar">
    <a className="brand" href="#" aria-label="Haven home"><span className="brand-mark"><Icon name="home" size={23} /></span>haven<span className="brand-period">.</span></a>
    <div className="home-picker"><span className="home-picker-icon"><Icon name="home" /></span><div><b>{profile.home_name}</b><small>{locationLabel}</small></div><span className="down">⌄</span></div>
    <div className="nav-label">WORKSPACE</div>
    <nav>{NAV.map(([icon, text]) => <button key={text} className={(view === 'dashboard' && tab === text) ? 'nav-active' : ''} onClick={() => onNavigateTab(text)}><Icon name={icon} />{text}{text === 'Devices' && <span className="nav-count">{deviceCount}</span>}</button>)}
    </nav>
    <div className="sidebar-bottom">
      <div className="connection"><i className={`status-dot ${mqttConnected ? '' : 'bad'}`} /><span>{mqttConnected ? 'Home connected' : 'MQTT offline'}<small>{mqttConnected ? 'All systems running smoothly' : 'Check broker settings'}</small></span></div>
      <button className={view === 'settings' ? 'nav-active' : ''} onClick={() => onViewChange('settings')}><Icon name="settings" />Settings</button>
      <button className={view === 'profile' ? 'nav-active' : ''} onClick={() => onViewChange('profile')}><Icon name="user" />Profile</button>
      <div className="profile"><div className="avatar">{initials}</div><span><b>{profile.name}</b><small>Personal account</small></span><button aria-label="Account settings" onClick={() => onViewChange('profile')}>⌄</button></div>
    </div>
  </aside>;
}
