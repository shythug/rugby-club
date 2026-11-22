import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MapPin, Pause, Play, Tv } from 'lucide-react';
import { useUpcomingEvents, dt } from '../api.js';

const SLIDE_SECONDS = 4;
const safeUrl = u => (/^https?:\/\//i.test((u || '').trim()) ? u.trim() : null);

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  return now;
}

function Countdown({ to }) {
  const left = new Date(to).getTime() - useNow();
  if (left <= 0) return <p className="ev-live inline-flex items-center gap-2 rounded bg-red-600 px-4 py-2 text-xl font-black"><span className="h-3 w-3 animate-pulse rounded-full bg-white" />LIVE NOW</p>;
  const s = Math.floor(left / 1000);
  const parts = [['Days', Math.floor(s / 86400)], ['Hours', Math.floor(s / 3600) % 24], ['Mins', Math.floor(s / 60) % 60], ['Secs', s % 60]];
  return (
    <div className="flex gap-2" role="timer" aria-label="Time until kickoff">
      {parts.map(([l, v]) => (
        <div key={l} className="ev-box w-14 rounded bg-white/10 py-1 text-center backdrop-blur">
          <div className="text-2xl font-black tabular-nums">{String(v).padStart(2, '0')}</div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-gold">{l}</div>
        </div>
      ))}
    </div>
  );
}

function Ball({ className = '' }) {
  return (
    <svg className={className} width="64" height="40" viewBox="0 0 64 40" aria-hidden="true">
      <ellipse cx="32" cy="20" rx="30" ry="17" fill="#B5602B" stroke="#5a2d0c" strokeWidth="2" />
      <line x1="16" y1="20" x2="48" y2="20" stroke="#fff" strokeWidth="2" />
      {[24, 32, 40].map(x => <line key={x} x1={x} y1="15" x2={x} y2="25" stroke="#fff" strokeWidth="1.6" />)}
    </svg>
  );
}

function EmptyState() {
  const words = ['NO', 'SCHEDULED', 'EVENTS'];
  let n = 0;
  return (
    <div className="ev-stage relative grid min-h-[20rem] place-items-center overflow-hidden rounded-xl p-6 text-center text-white">
      <div className="ev-stripes" aria-hidden="true" />
      <Ball className="ev-ball" />
      <div className="relative z-10">
        <h2 className="flex flex-wrap justify-center gap-x-5 text-4xl sm:text-6xl" aria-label="No scheduled events">
          {words.map(w => (
            <span key={w} className="inline-flex" aria-hidden="true">
              {[...w].map(ch => <span key={n} className="ev-letter inline-block" style={{ animationDelay: `${n++ * 110}ms` }}>{ch}</span>)}
            </span>
          ))}
        </h2>
        <p className="ev-fade mt-4 text-lg text-white/80">New matches and events will appear here the moment they are announced.</p>
      </div>
    </div>
  );
}

export default function EventsShowcase() {
  const events = useUpcomingEvents();
  const [i, setI] = useState(0);
  const [cycle, setCycle] = useState(0); // bumping this restarts the slide animations
  const [paused, setPaused] = useState(false);
  const count = events.length;
  useEffect(() => { if (i >= count) setI(0); }, [count, i]);

  if (!count) return <section aria-label="Upcoming events"><EmptyState /></section>;

  const go = k => { setI((k + count) % count); setCycle(c => c + 1); };
  const e = events[Math.min(i, count - 1)];
  const url = safeUrl(e.stream_url);
  const home = !!e.is_home;

  return (
    <section aria-label="Upcoming events" aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="mb-2 flex items-end justify-between gap-2">
        <h2 className="text-3xl">Upcoming events</h2>
        <Link to="/matches?tab=Upcoming events" className="font-bold underline">All events</Link>
      </div>

      <div className="ev-stage relative min-h-[12rem] overflow-hidden rounded-xl text-white">
        <div className="ev-stripes" aria-hidden="true" />
        <Ball className="ev-ball" />

        {/* progress bars, like a story reel */}
        <div className="absolute inset-x-4 top-3 z-20 flex gap-1.5" aria-hidden="true">
          {events.map((ev, k) => (
            <button key={ev.event_id} type="button" tabIndex={-1} onClick={() => go(k)} className="h-1.5 flex-1 overflow-hidden rounded bg-white/25">
              <span key={k === i ? `a${cycle}` : `b${k}`} className={`block h-full bg-gold ${k < i ? 'w-full' : ''} ${k === i && count > 1 ? 'ev-bar' : ''} ${k === i && count === 1 ? 'w-full' : ''}`}
                style={k === i && count > 1 ? { animationDuration: `${SLIDE_SECONDS}s`, animationPlayState: paused ? 'paused' : 'running' } : undefined}
                onAnimationEnd={k === i && count > 1 ? () => go(i + 1) : undefined} />
            </button>
          ))}
        </div>

        <div key={`${e.event_id}-${cycle}`} className="relative z-10 flex min-h-[12rem] flex-col justify-center gap-2 px-6 py-6 sm:px-10" aria-live="off">
          <p className="ev-in text-sm font-bold text-gold" style={{ animationDelay: '0ms' }}>{e.opponent ? (home ? 'HOME' : 'AWAY') + ' · ' : ''}{e.competition || 'Event'} · {i + 1} of {count}</p>
          {e.opponent ? (
            <p className="ev-in text-2xl font-black leading-tight sm:text-4xl" style={{ animationDelay: '120ms', fontStretch: '75%' }}>
              <span className="text-white/80">{home ? 'GUSII WARRIORS' : e.opponent.toUpperCase()}</span>
              <span className="mx-3 text-gold">VS</span>
              {home ? e.opponent.toUpperCase() : 'GUSII WARRIORS'}
            </p>
          ) : (
            <p className="ev-in text-2xl font-black leading-tight sm:text-4xl" style={{ animationDelay: '120ms', fontStretch: '75%' }}>{e.title.toUpperCase()}</p>
          )}
          {e.description && <p className="ev-in text-sm text-white/80" style={{ animationDelay: '200ms' }}>{e.description}</p>}
          <p className="ev-in flex flex-wrap items-center gap-x-4 text-sm" style={{ animationDelay: '260ms' }}>
            <span>{dt(e.event_date)}</span>
            {e.venue && <span className="flex items-center gap-1"><MapPin size={16} className="text-gold" />{e.venue}</span>}
          </p>
          <div className="ev-in" style={{ animationDelay: '440ms' }}><Countdown to={e.event_date} /></div>
          <div className="ev-in flex flex-wrap gap-2" style={{ animationDelay: '560ms' }}>
            <Link to="/matches" className="btn">View events</Link>
            {url && <a href={url} target="_blank" rel="noopener noreferrer" className="btn !bg-white !text-ink"><Tv size={18} />Watch livestream</a>}
          </div>
        </div>

        <div className="absolute bottom-3 right-3 z-20 flex gap-2">
          {count > 1 && <>
            <button type="button" className="rounded-full bg-white/15 p-2 hover:bg-white/30" aria-label="Previous event" onClick={() => go(i - 1)}><ChevronLeft size={20} /></button>
            <button type="button" className="rounded-full bg-white/15 p-2 hover:bg-white/30" aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused(p => !p)}>{paused ? <Play size={20} /> : <Pause size={20} />}</button>
            <button type="button" className="rounded-full bg-white/15 p-2 hover:bg-white/30" aria-label="Next event" onClick={() => go(i + 1)}><ChevronRight size={20} /></button>
          </>}
        </div>
      </div>
    </section>
  );
}