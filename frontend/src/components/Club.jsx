import { useState } from 'react';
import { api, useApi } from '../api.js';

export function Club() {
  const blank = { fullName: '', age: '', phone: '', email: '', preferredPosition: '', previousClub: '' };
  const [f, setF] = useState(blank); const [msg, setMsg] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async e => { e.preventDefault(); setMsg(''); try { await api('/trials', { method: 'POST', body: f }); setMsg('Thanks. The coaches will call you before the next training.'); setF(blank); } catch (er) { setMsg(er.message); } };
  return (
    // Full-width green-950 layer, so the sides and the area below the content are green too
    <div className="min-h-[calc(100vh-7.5rem)] bg-green-950 text-white">
      <div className="wrap grid md:grid-cols-2 gap-8">
        <div><h1 className="text-4xl mb-3">The Club</h1>
          <p className="mb-3">We are majorly a senior club with one squad. Everyone who pulls on the jersey plays for the same team.</p>
          <h2 className="text-2xl mt-4">Matchday entry</h2><p>Gates open two hours before kickoff. Tickets are sold at the gate and at the clubhouse. Parking is on the east side of the ground.</p>
          <h2 className="text-2xl mt-4">Training</h2><p>Monday to Friday, 3:00 pm, at Sameta Grounds.</p></div>
        <form onSubmit={submit} className="bg-white text-ink rounded p-5 space-y-3"><h2 className="text-2xl">Club's trial sign-up</h2>
          {[['fullName', 'Full name'], ['age', 'Age', 'number'], ['phone', 'Phone', 'tel'], ['email', 'Email (optional)', 'email'], ['preferredPosition', 'Preferred position'], ['previousClub', 'Previous club']].map(([k, l, t]) =>
            <label key={k} className="block"><span className="text-sm font-bold">{l}</span><input className="inp" type={t || 'text'} value={f[k]} onChange={set(k)} required={['fullName', 'age', 'phone'].includes(k)} /></label>)}
          <button className="btn">Sign up for trials</button>{msg && <p role="status">{msg}</p>}</form>
      </div>
    </div>
  );
}

const tiers = [['MAIN_JERSEY', 'Main jersey', 'Sportpesa'], ['MATCH_BALL', 'Match ball', 'Gilberts'], ['PLAYER', 'Player sponsor', 'Sportpesa'], ['PITCHSIDE', 'Pitchside banner', 'Sportpesa']];
export function Sponsors() {
  const sponsors = useApi('/sponsors');
  return (<div className="wrap"><h1 className="text-4xl mb-4">Sponsors</h1>
    <div className="grid md:grid-cols-2 gap-4">{tiers.map(([k, t, d]) => <div key={k} className="bg-white rounded p-4"><h2 className="text-2xl">{t}</h2><p>{d}</p>
      <ul className="mt-2 font-bold">{sponsors.filter(s => s.tier === k).map(s => <li key={s.sponsor_id}><a href={s.website_url} target="_blank" rel="noreferrer" className="underline">{s.name}</a></li>)}</ul></div>)}</div>
    <p className="mt-6">To partner with the club, email <a className="underline" href="mailto:partners@club.co.ke">gielbarrack92@gmail.com</a>.</p></div>);
}
