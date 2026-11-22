import { useState } from 'react';
import { X } from 'lucide-react';
import { useApi } from '../api.js';

const groups = [['FORWARD', 'Forwards'], ['BACK', 'Backs'], ['STAFF', 'Coaching and medical staff']];

export default function Squad() {
  const players = useApi('/players');
  const [sel, setSel] = useState(null);

  return (
    // Full-width green-950 layer, so the sides and the area below the content are green too
    <div className="min-h-[calc(100vh-7.5rem)] bg-green-950 text-white">
      <div className="wrap">
        <h1 className="text-4xl mb-4">The Squad</h1>

        {groups.map(([g, label]) => {
          const list = players.filter(p => p.position_group === g);
          if (!list.length) return null; // hide empty groups
          return (
            <section key={g} className="mb-8">
              <h2 className="text-2xl mb-2">{label}</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {list.map(p => (
                  <button
                    key={p.player_id}
                    onClick={() => setSel(p)}
                    className="bg-amber-600 text-ink rounded p-3 text-left hover:ring-2 hover:ring-white focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <div className="aspect-square bg-green-950/15 rounded mb-2 grid place-items-center text-5xl font-black text-green-950">
                      {p.photo_url
                        ? <img src={p.photo_url} alt={p.full_name} className="w-full h-full object-cover rounded" />
                        : (p.jersey_number ?? '·')}
                    </div>
                    <b>{p.full_name}</b>
                    <p className="text-sm">{p.specific_position}</p>
                  </button>
                ))}
              </div>
            </section>
          );
        })}

        {sel && (
          <div className="fixed inset-0 bg-ink/70 z-40 grid place-items-center p-4" role="dialog" aria-modal="true" onClick={() => setSel(null)}>
            <div className="bg-white text-ink rounded max-w-md w-full p-6 relative" onClick={e => e.stopPropagation()}>
              <button className="absolute right-3 top-3" onClick={() => setSel(null)} aria-label="Close"><X /></button>
              <h2 className="text-3xl">#{sel.jersey_number} {sel.full_name}</h2>
              <p className="font-bold text-pitch">{sel.specific_position}</p>
              <dl className="grid grid-cols-3 gap-2 mt-4 text-center">
                {[['Height', sel.height_cm && sel.height_cm + ' cm'], ['Weight', sel.weight_kg && sel.weight_kg + ' kg'], ['Apps', sel.appearances], ['Tries', sel.tries], ['Points', sel.points]].map(([k, v]) => (
                  <div key={k} className="bg-mist rounded p-2"><dt className="text-xs">{k}</dt><dd className="font-black text-xl">{v ?? '-'}</dd></div>
                ))}
              </dl>
              <div className="mt-4 p-3 border-2 border-dashed border-gold rounded text-center">
                {sel.sponsor_name ? <>Sponsored by <b>{sel.sponsor_name}</b></> : <a className="btn" href="/sponsors">Sponsor this player</a>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
