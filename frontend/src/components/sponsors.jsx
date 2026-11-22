import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, X, ExternalLink, Heart } from 'lucide-react';
import { useApi } from '../api.js';

const TIERS = [
  ['MAIN_JERSEY', 'Principal partner', 'On the front of our match jersey'],
  ['MATCH_BALL', 'Match ball partners', 'Their name on the match ball at every home game'],
  ['PLAYER', 'Player sponsors', 'Backing our players on and off the pitch'],
  ['PITCHSIDE', 'Pitchside partners', 'Seen by every supporter on matchday'],
];
const BADGE = { MAIN_JERSEY: 'Principal partner', MATCH_BALL: 'Match ball partner', PLAYER: 'Player sponsor', PITCHSIDE: 'Pitchside partner' };
const safeUrl = u => (/^https?:\/\//i.test((u || '').trim()) ? u.trim() : null);
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useInView(threshold = 0.35) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { setInView(e.isIntersecting); if (e.isIntersecting) setSeen(true); }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, inView, seen];
}

// Video plays (muted, looping) only while the card is on screen; otherwise the logo or photo shows
function Media({ s, play }) {
  const vref = useRef(null);
  useEffect(() => {
    const v = vref.current; if (!v) return;
    if (play && !reduceMotion()) v.play().catch(() => {}); else v.pause();
  }, [play]);
  if (s.video_url) return <video ref={vref} src={`${s.video_url}#t=0.1`} poster={s.logo_url || undefined} muted loop playsInline preload="metadata" className="sp-media" />;
  if (s.logo_url) return <img src={s.logo_url} alt={`${s.name} logo`} loading="lazy" className="sp-media sp-img" />;
  return <div className="sp-media grid place-items-center bg-gradient-to-br from-green-900 to-ink text-white text-6xl font-black" aria-hidden="true">{s.name.slice(0, 1)}</div>;
}

function SponsorCard({ s, index, featured, onOpen }) {
  const [ref, inView, seen] = useInView();
  return (
    <button ref={ref} type="button" onClick={() => onOpen(s)} aria-label={`${s.name}: open their story`}
      style={{ animationDelay: `${(index % 6) * 90}ms` }}
      className={`sp-card text-left ${seen ? 'sp-in' : 'opacity-0'} ${featured ? 'sp-featured sm:col-span-2 lg:col-span-3' : ''}`}>
      <div className="bg-green-950 text-white rounded-xl overflow-hidden">
        <div className={`sp-frame ${featured ? 'aspect-[21/9]' : 'aspect-[16/10]'}`}>
          <Media s={s} play={inView} />
          {s.video_url && <span className="sp-play" aria-hidden="true"><Play size={22} fill="currentColor" /></span>}
          <span className="absolute left-3 top-3 rounded bg-green-950/90 text-white text-xs font-bold px-2 py-1">{BADGE[s.tier] || 'Partner'}</span>
        </div>
        <div className="p-4">
          <h3 className="text-xl">{s.name}</h3>
          {s.tagline && <p className="text-sm text-white/70">{s.tagline}</p>}
          <span className="mt-2 inline-block text-sm font-bold text-gold underline">{s.video_url ? 'Watch their story' : 'Read more'}</span>
        </div>
      </div>
    </button>
  );
}

function SponsorModal({ s, onClose }) {
  const closeRef = useRef(null);
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  const site = safeUrl(s.website_url);
  return (
    <div className="fixed inset-0 z-50 bg-ink/80 grid place-items-center p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-label={s.name} onClick={onClose}>
      <div className="sp-modal bg-green-950 text-white rounded-xl max-w-2xl w-full overflow-hidden relative" onClick={e => e.stopPropagation()}>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 rounded-full bg-white/90 p-2 text-ink"><X size={20} /></button>
        {s.video_url
          ? <video src={s.video_url} controls autoPlay playsInline poster={s.logo_url || undefined} className="w-full max-h-[55vh] bg-ink" />
          : s.logo_url && <div className="bg-mist p-6 grid place-items-center"><img src={s.logo_url} alt={`${s.name} logo`} className="max-h-[45vh] w-auto object-contain" /></div>}
        <div className="p-6">
          <p className="inline-flex items-center gap-2 text-sm font-bold text-gold"><Heart size={16} className="text-red-500" fill="currentColor" />{BADGE[s.tier] || 'Partner'} of Gusii Warriors RFC</p>
          <h2 className="text-3xl mt-1">{s.name}</h2>
          {s.tagline && <p className="text-lg text-white/80">{s.tagline}</p>}
          {s.description && <p className="mt-3 whitespace-pre-line">{s.description}</p>}
          <p className="mt-3 font-bold">Thank you for backing the club.</p>
          {site && <a href={site} target="_blank" rel="noopener noreferrer" className="btn mt-4"><ExternalLink size={18} />Visit their website</a>}
        </div>
      </div>
    </div>
  );
}

export default function Sponsors() {
  const sponsors = useApi('/sponsors');
  const [open, setOpen] = useState(null);
  let n = 0;
  return (
    // Full-width amber-600 layer, so the sides and the area below the content are amber too
    <div className="min-h-[calc(100vh-7.5rem)] bg-amber-600 text-ink">
      <div className="wrap">
        <section className="rounded bg-green-950 text-white p-8 mb-8">
          <h1 className="text-4xl sm:text-5xl">Our partners</h1>
          <p className="mt-3 max-w-2xl text-lg">
            <Heart size={20} className="inline text-gold animate-pulse mr-1" fill="currentColor" aria-hidden="true" />
            Gusii Warriors RFC runs on the belief of these businesses and people. Thank you for backing the club, the players and our community.
          </p>
        </section>

        {sponsors.length === 0 && <p className="mb-8 font-bold">Our partners will appear here soon.</p>}

        {TIERS.map(([key, title, blurb]) => {
          const list = sponsors.filter(s => s.tier === key);
          if (!list.length) return null;
          return (
            <section key={key} className="mb-10" aria-label={title}>
              <h2 className="text-2xl">{title}</h2>
              <p className="text-ink mb-3">{blurb}</p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {list.map(s => <SponsorCard key={s.sponsor_id} s={s} index={n++} featured={key === 'MAIN_JERSEY'} onOpen={setOpen} />)}
              </div>
            </section>
          );
        })}

        <section className="rounded bg-green-950 text-white p-6 border-l-8 border-gold" aria-label="Become a partner">
          <h2 className="text-2xl">Become a partner</h2>
          <p className="mb-3">Put your brand in front of every supporter. Choose how you want to be seen:</p>
          <ul className="grid sm:grid-cols-2 gap-2 mb-4">{TIERS.map(([k, t, b]) => <li key={k} className="rounded bg-white/10 p-3"><b>{t}</b><br /><span className="text-sm text-white/80">{b}</span></li>)}</ul>
          <a className="btn" href="mailto:partners@club.co.ke">Talk to us about partnering</a>
        </section>

        {open && <SponsorModal s={open} onClose={() => setOpen(null)} />}
      </div>
    </div>
  );
}

// Scrolling strip of partner logos for the home page
export function SponsorStrip({ sponsors }) {
  if (!sponsors.length) return null;
  const items = [...sponsors, ...sponsors];
  return (
    <section aria-label="Sponsors">
      <div className="flex flex-wrap items-end justify-between gap-2 mb-2">
        <h2 className="text-xl">Proudly supported by</h2>
        <Link to="/sponsors" className="underline font-bold">Meet our partners</Link>
      </div>
      <div className="sp-marquee bg-white rounded py-4">
        <div className="sp-track">
          {items.map((s, i) => (
            <Link key={i} to="/sponsors" className="sp-chip" aria-hidden={i >= sponsors.length} tabIndex={i >= sponsors.length ? -1 : 0}>
              {s.logo_url ? <img src={s.logo_url} alt={i < sponsors.length ? s.name : ''} className="h-12 w-auto" /> : <span className="font-black text-xl whitespace-nowrap">{s.name}</span>}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}