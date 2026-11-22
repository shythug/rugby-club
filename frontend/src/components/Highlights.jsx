import { useEffect, useMemo, useState } from 'react';
import { Play, X } from 'lucide-react';
import { useApi, dt } from '../api.js';

const hasNum = v => v !== null && v !== undefined && v !== '';
const matchLine = f => hasNum(f.our_score) && hasNum(f.opponent_score)
  ? (f.is_home ? `Gusii Warriors ${f.our_score} - ${f.opponent_score} ${f.opponent}` : `${f.opponent} ${f.opponent_score} - ${f.our_score} Gusii Warriors`)
  : (f.is_home ? `Gusii Warriors v ${f.opponent}` : `${f.opponent} v Gusii Warriors`);

function Player({ h, onClose }) {
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-ink/90 grid place-items-center p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-label={h.title} onClick={onClose}>
      <div className="relative w-full max-w-3xl" onClick={e => e.stopPropagation()}>
        <button type="button" onClick={onClose} className="absolute -top-10 right-0 flex items-center gap-1 font-bold text-white"><X size={20} />Close</button>
        <video src={h.video_url} controls autoPlay playsInline poster={h.thumbnail_url || undefined} className="mx-auto block max-h-[70vh] w-full rounded bg-ink" />
        <div className="mt-3 rounded bg-white p-4">
          <h2 className="text-2xl">{h.title}</h2>
          <p className="font-bold text-pitch">{matchLine(h)}</p>
          <p className="text-sm text-ink/70">{dt(h.match_date)} · {h.competition}{h.venue ? ` · ${h.venue}` : ''}</p>
          {h.description && <p className="mt-2 whitespace-pre-line">{h.description}</p>}
        </div>
      </div>
    </div>
  );
}

// Archive of every after-match highlight, grouped by the fixture that produced it
export default function Highlights() {
  const all = useApi('/highlights');
  const [q, setQ] = useState('');
  const [season, setSeason] = useState('ALL');
  const [open, setOpen] = useState(null);

  const seasons = useMemo(() => [...new Set(all.map(h => new Date(h.match_date).getFullYear()))].filter(Number.isFinite).sort((a, b) => b - a), [all]);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter(h =>
      (season === 'ALL' || new Date(h.match_date).getFullYear() === +season) &&
      (!needle || [h.title, h.opponent, h.competition, h.description].some(x => String(x || '').toLowerCase().includes(needle))));
  }, [all, q, season]);
  const groups = useMemo(() => {
    const map = new Map();
    for (const h of filtered) {
      if (!map.has(h.fixture_id)) map.set(h.fixture_id, { fixture: h, items: [] });
      map.get(h.fixture_id).items.push(h);
    }
    return [...map.values()];
  }, [filtered]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="min-w-[14rem] flex-1"><span className="text-sm font-bold">Search highlights</span>
          <input className="inp" placeholder="Opponent, title or competition" value={q} onChange={e => setQ(e.target.value)} /></label>
        <label><span className="text-sm font-bold">Season</span>
          <select className="inp" value={season} onChange={e => setSeason(e.target.value)}>
            <option value="ALL">All seasons</option>{seasons.map(y => <option key={y} value={y}>{y}</option>)}
          </select></label>
      </div>

      <p className="mb-3 text-sm text-ink/70">{filtered.length} highlight{filtered.length === 1 ? '' : 's'} from {groups.length} match{groups.length === 1 ? '' : 'es'}</p>
      {all.length === 0 && <p>No highlights have been uploaded yet. Check back after the next match.</p>}
      {all.length > 0 && filtered.length === 0 && <p>No highlights match your search.</p>}

      <div className="space-y-8">
        {groups.map(({ fixture, items }) => (
          <section key={fixture.fixture_id} aria-label={matchLine(fixture)}>
            <h3 className="text-xl">{matchLine(fixture)}</h3>
            <p className="mb-2 text-sm text-ink/70">{dt(fixture.match_date)} · {fixture.competition}</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map(h => (
                <button key={h.highlight_id} type="button" onClick={() => setOpen(h)} aria-label={`Play ${h.title}`}
                  className="group overflow-hidden rounded-xl bg-white text-left shadow transition hover:-translate-y-1 hover:shadow-xl">
                  <div className="relative aspect-video bg-ink">
                    {h.thumbnail_url
                      ? <img src={h.thumbnail_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                      : <video src={`${h.video_url}#t=1`} preload="metadata" muted playsInline className="h-full w-full object-cover" />}
                    <span className="absolute inset-0 grid place-items-center bg-black/25 transition group-hover:bg-black/10">
                      <span className="grid h-14 w-14 place-items-center rounded-full bg-gold text-ink"><Play size={26} fill="currentColor" /></span>
                    </span>
                  </div>
                  <div className="p-3">
                    <h4 className="font-bold">{h.title}</h4>
                    {h.description && <p className="line-clamp-2 text-sm text-ink/70">{h.description}</p>}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      {open && <Player h={open} onClose={() => setOpen(null)} />}
    </div>
  );
}