import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { Menu, X, Bell } from 'lucide-react';
import { useUpcomingEvents } from '../api.js';

const links = [['/', 'Home'], ['/matches', 'Matches'], ['/squad', 'The Squad'], ['/news', 'News'], ['/shop', 'Shop'], ['/club', 'The Club'], ['/sponsors', 'Sponsors']];

// Bell: rings and emits sound waves while there are upcoming events, stays still when there are none
function EventsBell({ count, onClick }) {
  const has = count > 0;
  const label = has ? `${count} upcoming event${count === 1 ? '' : 's'}` : 'No scheduled events';
  return (
    <Link to="/matches?tab=events" onClick={onClick} aria-label={label} title={label} className="relative grid h-11 w-11 place-items-center rounded-full text-white hover:text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">
      {has && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full text-gold" viewBox="0 0 44 44" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" style={{ overflow: 'visible' }}>
          <path className="bell-wave" d="M7 15 Q3 22 7 29" /><path className="bell-wave bell-wave-2" d="M2 11 Q-4 22 2 33" />
          <path className="bell-wave" d="M37 15 Q41 22 37 29" /><path className="bell-wave bell-wave-2" d="M42 11 Q48 22 42 33" />
        </svg>
      )}
      <span className={`inline-block ${has ? 'bell-ring text-gold' : ''}`}><Bell size={26} fill={has ? 'currentColor' : 'none'} /></span>
      {has && <span className="bell-badge absolute right-0 top-0 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-red-600 px-1 text-xs font-black text-white">{count}</span>}
    </Link>
  );
}

export default function Navbar() {
  const events = useUpcomingEvents();
  const [open, setOpen] = useState(false);

  const desktop = ({ isActive }) =>
    `px-3 py-2 font-bold border-b-4 ${isActive ? 'text-gold border-gold' : 'text-white border-transparent hover:text-gold'}`;
  const mobile = ({ isActive }) =>
    `px-3 py-3 font-bold border-l-4 ${isActive ? 'text-gold border-gold bg-white/10' : 'text-white border-transparent'}`;

  return (
    <header className="bg-amber-600 sticky top-0 z-30 shadow-lg border-b-4 border-gold">
      <nav className="mx-auto max-w-6xl px-4 flex items-center justify-between h-20" aria-label="Main">
        <Link to="/" className="flex items-center gap-3" onClick={() => setOpen(false)}>
          <img src="/giel.png" alt="Gusii Warriors Rugby Club logo" className="h-16 w-auto rounded-lg ring-2 ring-gold" />
          <span className="leading-none text-white">
            <span className="block text-2xl font-black tracking-wide" style={{ fontStretch: '75%' }}>GUSII WARRIORS</span>
            <span className="block text-xs font-bold tracking-[0.25em] text-gold mt-1">RFC</span>
          </span>
        </Link>

        <div className="hidden lg:flex items-center">
          {links.map(([to, l]) => (
            <NavLink key={to} to={to} end={to === '/'} className={desktop}>{l}</NavLink>
          ))}
          <div className="ml-2"><EventsBell count={events.length} /></div>
        </div>

        <div className="lg:hidden flex items-center gap-2 text-white">
          <EventsBell count={events.length} onClick={() => setOpen(false)} />
          <button onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>
            {open ? <X size={28} /> : <Menu size={28} />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="lg:hidden flex flex-col px-4 pb-4 bg-amber-600 border-t border-white/20" onClick={() => setOpen(false)}>
          {links.map(([to, l]) => (
            <NavLink key={to} to={to} end={to === '/'} className={mobile}>{l}</NavLink>
          ))}
        </div>
      )}
    </header>
  );
}