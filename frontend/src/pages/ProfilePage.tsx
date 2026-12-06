import { useState } from 'react';
import type { Profile } from '../lib/types';

interface ProfilePageProps {
  profile: Profile;
  initials: string;
  saveProfile: (p: Profile) => void;
}

// Profile page: local dashboard identity (no login in this project).
export default function ProfilePage({ profile, initials, saveProfile }: ProfilePageProps) {
  const [form, setForm] = useState<Profile>(profile);
  return <div className="page">
    <section className="page-heading"><div><div className="eyebrow">PROFILE</div><h1>Profile</h1><p>No login required — this is just your local dashboard identity.</p></div></section>
    <div className="settings-card">
      <div className="profile-head"><div className="avatar big">{initials}</div><span><b>{form.name || '—'}</b><small>{form.home_name} · Personal account</small></span></div>
      <form onSubmit={e => { e.preventDefault(); saveProfile(form); }}>
        <label>Display name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></label>
        <label>Home name<input value={form.home_name} onChange={e => setForm({ ...form, home_name: e.target.value })} /></label>
        <label>Email (optional)<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label>
        <div className="form-row">
          <label>Temperature unit<select value={form.unit_temperature} onChange={e => setForm({ ...form, unit_temperature: e.target.value })}><option value="celsius">Celsius (°C)</option><option value="fahrenheit">Fahrenheit (°F)</option></select></label>
          <label>Theme<select value={form.theme} onChange={e => setForm({ ...form, theme: e.target.value })}><option value="light">Light</option><option value="dark">Dark</option></select></label>
        </div>
        <button className="primary">Save profile</button>
      </form>
    </div>
  </div>;
}
