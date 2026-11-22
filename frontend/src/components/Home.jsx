import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { useApi, dt } from '../api.js';
import { StandingsTable } from './Matches.jsx';
import Runner from './Runner.jsx';
import EventsShowcase from './EventsShowcase.jsx';
import SocialLinks from './SocialLinks.jsx';

// A match counts as live from 15 minutes before kickoff until 3 hours after
const isLive = (d, now) => {
  const t = new Date(d).getTime();
  return Number.isFinite(t) && now >= t - 15 * 60 * 1000 && now <= t + 3 * 60 * 60 * 1000;
};
const hasNum = (v) => v !== null && v !== undefined && v !== '';

function Reveal({ children, className = '' }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`${seen ? 'reveal-in' : 'opacity-0'} ${className}`}
    >
      {children}
    </div>
  );
}

export default function Home() {
  const initialFixtures = useApi('/fixtures'),
    results = useApi('/results'),
    news = useApi('/news'),
    standings = useApi('/standings');

  const [fresh, setFresh] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const fixtures = fresh || initialFixtures;

  // Skip postponed matches
  const next = fixtures.find((f) => f.status !== 'POSTPONED'),
    last = results[0];

  const liveNow = Boolean(next && isLive(next.match_date, now));
  const showScore = liveNow && hasNum(next.our_score) && hasNum(next.opponent_score);
  const liveText = liveNow ? next.live_updates || next.scorers_summary : '';

  // Re-check "is it live?" every 30 seconds
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  // While a match is live, fetch fresh scores and updates every 20 seconds
  useEffect(() => {
    if (!liveNow) return;
    let stop = false;
    const poll = async () => {
      try {
        const r = await fetch('/api/fixtures');
        if (r.ok) {
          const d = await r.json();
          if (!stop && Array.isArray(d)) setFresh(d);
        }
      } catch {
        // keep showing the current data if one refresh fails
      }
    };
    poll();
    const id = setInterval(poll, 20000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [liveNow]);

  return (
    <div className="min-h-screen bg-green-950 text-white">
      <section className="bg-green-950 text-white">
        <div className="mx-auto max-w-6xl px-4 py-10">
          {liveNow && (
            <span className="mb-3 inline-flex items-center gap-2 rounded bg-red-600 px-3 py-1 text-sm font-black uppercase tracking-wider text-white">
              <span className="h-2 w-2 animate-ping rounded-full bg-white" />
              Live now
            </span>
          )}

          <p className="text-gold font-bold">
            {next
              ? (next.is_home ? 'Home' : 'Away') + ' · ' + next.competition
              : 'Season 2026/27'}
          </p>
          <h1 className="text-5xl sm:text-7xl mt-2 leading-none">
            {next ? <>vs {next.opponent}</> : 'Back this squad'}
          </h1>

          {showScore && (
            <p className="mt-3 text-3xl font-black text-gold">
              {next.is_home
                ? `Gusii Warriors ${next.our_score} - ${next.opponent_score} ${next.opponent}`
                : `${next.opponent} ${next.opponent_score} - ${next.our_score} Gusii Warriors`}
            </p>
          )}

          {next && (
            <p className="mt-4 text-lg">
              {dt(next.match_date)}, {next.venue}
            </p>
          )}

          {liveText && (
            <p className="mt-3 max-w-2xl whitespace-pre-line rounded border border-white/20 bg-black/20 p-3 text-sm">
              <span className="block font-bold text-gold">Live match updates</span>
              {liveText}
            </p>
          )}

          <Link to="/matches" className="btn mt-6">
            {liveNow ? 'Follow the match live' : 'See fixtures'}
          </Link>
        </div>
      </section>

      <div className="wrap space-y-10 bg-green-950">
        <section className="grid md:grid-cols-2 gap-4" aria-label="Match centre">
          <div className="bg-amber-600 text-ink rounded p-5 border-l-8 border-pitch">
            <h2 className="text-xl font-bold">Last result</h2>
            {last ? (
              <>
                <p className="text-4xl font-black mt-2">
                  {last.is_home ? 'Us' : last.opponent}{' '}
                  {last.is_home ? last.our_score : last.opponent_score} -{' '}
                  {last.is_home ? last.opponent_score : last.our_score}{' '}
                  {last.is_home ? last.opponent : 'Us'}
                </p>
                <Link className="underline font-bold" to="/matches">
                  Read the match report
                </Link>
              </>
            ) : (
              <p>No results yet.</p>
            )}
          </div>

          <div className="bg-amber-600 text-ink rounded p-5 border-l-8 border-pitch">
            <h2 className="text-xl font-bold">
              {liveNow ? 'Playing now' : 'Next fixture'}
            </h2>
            {next ? (
              <>
                {liveNow && (
                  <span className="mt-1 inline-flex items-center gap-1.5 rounded bg-red-600 px-2 py-0.5 text-xs font-black uppercase text-white">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                    Live
                  </span>
                )}
                <p className="text-2xl font-black mt-2">{next.opponent}</p>
                <p>{dt(next.match_date)}</p>
                <p className="flex items-center gap-1">
                  <MapPin size={16} />
                  {next.venue}
                </p>
                <Link to="/matches" className="btn mt-3">
                  More info
                </Link>
              </>
            ) : (
              <p>Fixtures will be announced soon.</p>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-3xl mb-3">Latest news and team sheets</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {news.slice(0, 3).map((n) => (
              <article
                key={n.news_id}
                className="bg-amber-600 text-ink rounded p-4"
              >
                <p className="text-sm font-bold text-ink">
                  {n.category.replace(/_/g, ' ')}
                </p>
                <h3 className="text-xl font-bold">{n.title}</h3>
                <p className="text-sm mt-1">{n.summary}</p>
              </article>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-3xl mb-3">League standings</h2>
          <div className="[&_.bg-white]:!bg-amber-600 [&_.bg-white]:text-ink [&_tr.font-bold]:!bg-pitch [&_tr.font-bold]:!text-white">
            <StandingsTable rows={standings} compact />
          </div>
        </section>

        <Reveal>
          <section className="cta-sheen relative overflow-hidden bg-pitch text-white rounded p-6 pb-28 ring-2 ring-gold/50">
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl">Join the Gusii Warriors squad</h2>
                <p>Training Monday to Friday, 3:00 pm. Trials open all season.</p>
              </div>
              <Link to="/club" className="btn cta-pulse">
                Sign up for trials
              </Link>
            </div>
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-28"
              aria-hidden="true"
            >
              <div className="absolute inset-x-0 bottom-3 border-t-2 border-dashed border-white/30" />
              <div className="runner">
                <Runner />
              </div>
            </div>
          </section>
        </Reveal>

        {/* Replaces the old sponsor strip: animated upcoming-events showcase */}
              <EventsShowcase />
        <SocialLinks />
      </div>
    </div>
  );
}