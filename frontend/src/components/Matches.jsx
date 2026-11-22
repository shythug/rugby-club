import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { MapPin, Tv, Play, X, Radio } from 'lucide-react';
import { useApi, useUpcomingEvents, dt } from '../api.js';
import HighlightsLibrary from './Highlights.jsx';

const Vid = ({ src }) =>
  src ? (
    <video
      src={src}
      controls
      preload="metadata"
      className="w-full max-h-96 rounded mt-2 bg-ink"
    />
  ) : null;

function HighlightsButton({ f }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!f.video_url) return null;

  return (
    <>
      <button
        type="button"
        className="btn btn-dark"
        onClick={() => setOpen(true)}
      >
        <Play size={18} />
        Watch highlights
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-ink/90 grid place-items-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Highlights: ${f.opponent}`}
          onClick={() => setOpen(false)}
        >
          <div
            className="relative w-full max-w-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="absolute -top-10 right-0 text-white flex items-center gap-1 font-bold"
              onClick={() => setOpen(false)}
            >
              <X size={20} />
              Close
            </button>

            <video
              src={f.video_url}
              controls
              autoPlay
              playsInline
              className="mx-auto block max-h-[80vh] max-w-full rounded bg-ink"
            />
          </div>
        </div>
      )}
    </>
  );
}

// Livestream helpers: only real HTTP(S) links are shown or opened.
const safeUrl = (u) =>
  /^https?:\/\//i.test((u || '').trim()) ? u.trim() : null;

const hostOf = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

const isLive = (d, now = Date.now()) => {
  const t = new Date(d).getTime();

  if (!Number.isFinite(t)) return false;

  return (
    now >= t - 15 * 60 * 1000 &&
    now <= t + 3 * 60 * 60 * 1000
  );
};

// Computes live rugby match phase/minute from kickoff time
const getMatchClock = (d, now = Date.now()) => {
  const kickoff = new Date(d).getTime();
  if (!Number.isFinite(kickoff)) return 'LIVE';

  const diffMins = Math.floor((now - kickoff) / 60000);

  if (diffMins < 0) return `Kickoff in ${Math.abs(diffMins)}m`;
  if (diffMins <= 40) return `1st Half · ${diffMins}'`;
  if (diffMins <= 55) return 'Half-Time';
  if (diffMins <= 95) return `2nd Half · ${diffMins - 15}'`;
  return "80'+ · Closing stages";
};

function WatchButton({ f, replay = false, now = Date.now() }) {
  const url = safeUrl(f.stream_url);

  if (!url) return null;

  const live = !replay && isLive(f.match_date, now);

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Opens ${hostOf(url)}`}
      className={`btn ${live ? '!bg-red-600 !text-white' : ''}`}
    >
      {live ? (
        <span className="inline-block h-2 w-2 rounded-full bg-white animate-pulse" />
      ) : (
        <Tv size={18} />
      )}

      {replay
        ? 'Watch replay'
        : live
          ? 'Watch LIVE now'
          : 'Watch the livestream'}
    </a>
  );
}

export function StandingsTable({ rows = [], compact = false }) {
  const H = compact
    ? ['P', 'W', 'D', 'L', 'PTS', 'Form']
    : ['P', 'W', 'D', 'L', 'PD', 'BP', 'PTS'];

  return (
    <div className="overflow-x-auto bg-white text-ink rounded">
      <table className="w-full text-left">
        <thead className="bg-ink text-white">
          <tr>
            <th className="p-2">Team</th>
            {H.map((h) => (
              <th key={h} className="p-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.map((t) => (
            <tr
              key={t.team_id}
              className={
                t.is_our_team
                  ? 'bg-gold/30 font-bold'
                  : 'border-b'
              }
            >
              <td className="p-2">{t.team_name}</td>
              <td className="p-2">{t.played}</td>
              <td className="p-2">{t.won}</td>
              <td className="p-2">{t.drawn}</td>
              <td className="p-2">{t.lost}</td>

              {!compact && (
                <>
                  <td className="p-2">{t.points_diff}</td>
                  <td className="p-2">{t.bonus_points}</td>
                </>
              )}

              <td className="p-2">{t.total_points}</td>

              {compact && (
                <td className="p-2 tracking-widest">
                  {t.form}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function News() {
  const news = useApi('/news');
  const [open, setOpen] = useState(null);
  const [playing, setPlaying] = useState(null);

  // Opening or closing an article also stops its video
  const toggle = (id) => {
    setPlaying(null);
    setOpen(open === id ? null : id);
  };

  return (
    // Full-width green-950 layer, so the sides and the area below the content are green too
    <div className="min-h-[calc(100vh-7.5rem)] bg-green-950 text-white">
      <div className="wrap">
        <h1 className="text-4xl mb-4">News and team sheets</h1>

        <div className="space-y-3">
          {news.length === 0 && <p>No news yet.</p>}

          {news.map((n) => (
            <article
              key={n.news_id}
              className="bg-amber-600 text-ink rounded p-4"
            >
              <p className="text-sm font-bold text-green-950">
                {n.category.replace(/_/g, ' ')}
              </p>

              <h2 className="text-2xl">{n.title}</h2>

              {n.image_url && (
                <img
                  src={n.image_url}
                  alt=""
                  className="w-full max-h-72 object-cover rounded my-2"
                />
              )}

              <p>{n.summary}</p>

              {(n.content || n.video_url) && (
                <button
                  type="button"
                  className="underline font-bold"
                  onClick={() => toggle(n.news_id)}
                >
                  {open === n.news_id ? 'Close' : 'Read more'}
                </button>
              )}

              {open === n.news_id && (
                <div className="mt-2">
                  {n.content && (
                    <p className="whitespace-pre-line">{n.content}</p>
                  )}

                  {/* Video button sits at the bottom of the read-more section */}
                  {n.video_url && (
                    playing === n.news_id ? (
                      <div className="mt-3">
                        <video
                          src={n.video_url}
                          controls
                          autoPlay
                          playsInline
                          className="w-full max-h-96 rounded bg-ink"
                        />
                        <button
                          type="button"
                          className="mt-2 underline font-bold"
                          onClick={() => setPlaying(null)}
                        >
                          Close video
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-dark mt-3"
                        onClick={() => setPlaying(n.news_id)}
                      >
                        <Play size={18} />
                        Watch video
                      </button>
                    )
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

// Tabs on the Matches page (the bell links to /matches?tab=events)
const TABS = [
  ['fixtures', 'Fixtures'],
  ['results', 'Results'],
  ['highlights', 'Highlights'],
  ['standings', 'Standings'],
  ['events', 'Upcoming events'],
];

function EventCard({ e }) {
  const url = safeUrl(e.stream_url);
  const home = !!e.is_home;
  const ms = new Date(e.event_date).getTime() - Date.now();
  const when = ms < 864e5 ? 'Within 24 hours' : `In ${Math.ceil(ms / 864e5)} days`;

  return (
    <div className="bg-white text-ink rounded p-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {e.opponent && (
            <span
              className={`px-2 py-0.5 rounded text-sm font-bold ${
                home ? 'bg-pitch text-white' : 'bg-ink text-white'
              }`}
            >
              {home ? 'Home' : 'Away'}
            </span>
          )}
          <span className="px-2 py-0.5 rounded text-sm font-bold bg-gold text-ink">
            {when}
          </span>
        </div>

        <h2 className="text-2xl mt-1">{e.title}</h2>

        {e.opponent && (
          <p className="font-bold">
            {home
              ? `Gusii Warriors v ${e.opponent}`
              : `${e.opponent} v Gusii Warriors`}
          </p>
        )}

        <p>
          {dt(e.event_date)}
          {e.competition ? ` · ${e.competition}` : ''}
        </p>

        {e.description && (
          <p className="mt-1 whitespace-pre-line">{e.description}</p>
        )}

        {e.venue && (
          <a
            className="inline-flex items-center gap-1 underline"
            target="_blank"
            rel="noopener noreferrer"
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.venue)}`}
          >
            <MapPin size={16} />
            {e.venue}
          </a>
        )}
      </div>

      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          title={`Opens ${hostOf(url)}`}
          className="btn"
        >
          <Tv size={18} />
          Watch the livestream
        </a>
      )}
    </div>
  );
}

function EventsTab({ events }) {
  if (!events.length) {
    return (
      <p className="bg-white text-ink rounded p-4">
        No scheduled events right now. Events appear here 2 weeks before they start.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {events.map((e) => (
        <EventCard key={e.event_id} e={e} />
      ))}
    </div>
  );
}

export function Matches() {
  const { key, search } = useLocation();
  const wantsEvents = () => new URLSearchParams(search).get('tab') === 'events';
  const [tab, setTab] = useState(() => (wantsEvents() ? 'events' : 'fixtures'));

  // The bell links to /matches?tab=events, also when you are already on this page
  useEffect(() => {
    if (wantsEvents()) setTab('events');
  }, [key, search]);

  const events = useUpcomingEvents();

  const initialFixtures = useApi('/fixtures');
  const initialResults = useApi('/results');
  const standings = useApi('/standings');

  const [fixtures, setFixtures] = useState([]);
  const [results, setResults] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [lastUpdated, setLastUpdated] = useState(null);
  const [open, setOpen] = useState(null);

  // Sync initial data from useApi
  useEffect(() => {
    setFixtures(initialFixtures);
  }, [initialFixtures]);

  useEffect(() => {
    setResults(initialResults);
  }, [initialResults]);

  // Any currently live match (postponed matches are never live)
  const liveFixture = fixtures.find(
    (f) => f.status !== 'POSTPONED' && isLive(f.match_date, now)
  );
  const hasLive = Boolean(liveFixture);

  const streamFixture =
    liveFixture && safeUrl(liveFixture.stream_url)
      ? liveFixture
      : fixtures.find(
          (f) => f.status !== 'POSTPONED' && safeUrl(f.stream_url)
        );

  // Refresh live clock every 15 seconds
  useEffect(() => {
    const clockTimer = setInterval(() => {
      setNow(Date.now());
    }, 15000);

    return () => clearInterval(clockTimer);
  }, []);

  // Fetch fresh scores & live events while a match is live
  const refreshLiveData = useCallback(async () => {
    try {
      const [fxRes, resRes] = await Promise.all([
        fetch('/api/fixtures'),
        fetch('/api/results'),
      ]);

      if (fxRes.ok) {
        const fxData = await fxRes.json();
        if (Array.isArray(fxData)) setFixtures(fxData);
      }

      if (resRes.ok) {
        const resData = await resRes.json();
        if (Array.isArray(resData)) setResults(resData);
      }

      setLastUpdated(new Date());
    } catch {
      // Keep showing current state if a poll fails temporarily
    }
  }, []);

  // Depends on hasLive (true/false), not on the fixture object, so it
  // refreshes once every 15 seconds instead of looping nonstop
  useEffect(() => {
    if (!hasLive) return;

    refreshLiveData();
    const pollTimer = setInterval(refreshLiveData, 15000);

    return () => clearInterval(pollTimer);
  }, [hasLive, refreshLiveData]);

  return (
    // Full-width green-950 layer, so the sides and the area below the content are green too
    <div className="min-h-[calc(100vh-7.5rem)] bg-green-950 text-white">
    <div className="wrap">
      <h1 className="text-4xl mb-4">Matches</h1>

      {/* Live Match Center / Featured Livestream */}
      {(liveFixture || streamFixture) && (() => {
        const featured = liveFixture || streamFixture;
        const matchIsLive = isLive(featured.match_date, now);
        const hasScore =
          featured.our_score !== null &&
          featured.our_score !== undefined &&
          featured.opponent_score !== null &&
          featured.opponent_score !== undefined;

        return (
          <div className="mb-4 rounded bg-pitch text-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  {matchIsLive ? (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-600 text-white text-xs font-black uppercase tracking-wider">
                      <span className="h-2 w-2 rounded-full bg-white animate-ping" />
                      LIVE · {getMatchClock(featured.match_date, now)}
                    </span>
                  ) : (
                    <p className="font-bold text-gold">
                      Livestream available
                    </p>
                  )}

                  {matchIsLive && lastUpdated && (
                    <span className="text-xs text-white/70 inline-flex items-center gap-1">
                      <Radio size={12} />
                      Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  )}
                </div>

                <p className="text-xl font-black mt-1">
                  {featured.is_home
                    ? `Gusii Warriors ${hasScore ? featured.our_score : ''} v ${hasScore ? featured.opponent_score : ''} ${featured.opponent}`
                    : `${featured.opponent} ${hasScore ? featured.opponent_score : ''} v ${hasScore ? featured.our_score : ''} Gusii Warriors`}
                </p>

                {safeUrl(featured.stream_url) && (
                  <p className="text-sm text-white/70">
                    Opens on {hostOf(safeUrl(featured.stream_url))}
                  </p>
                )}
              </div>

              <WatchButton f={featured} now={now} />
            </div>

            {/* Live commentary / scorers feed when available */}
            {matchIsLive && (featured.live_updates || featured.scorers_summary) && (
              <div className="rounded bg-ink/40 p-3 text-sm whitespace-pre-line border border-white/15">
                <p className="font-bold text-gold mb-1">Live Match Updates</p>
                <p>{featured.live_updates || featured.scorers_summary}</p>
              </div>
            )}
          </div>
        );
      })()}

      {/* Tabs */}
      <div role="tablist" className="flex flex-wrap gap-2 mb-4">
        {TABS.map(([t, label]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`btn ${
              tab === t ? 'btn-dark' : 'bg-white'
            }`}
          >
            {label}
            {t === 'events' && events.length > 0 ? ` (${events.length})` : ''}
          </button>
        ))}
      </div>

      {/* Fixtures */}
      {tab === 'fixtures' && (
        <div className="space-y-3">
          {fixtures.length === 0 && (
            <p>No upcoming fixtures yet.</p>
          )}

          {fixtures.map((f) => {
            const off = f.status === 'POSTPONED';
            const fixtureLive = !off && isLive(f.match_date, now);
            const hasScore =
              f.our_score !== null &&
              f.our_score !== undefined &&
              f.opponent_score !== null &&
              f.opponent_score !== undefined;

            return (
              <div
                key={f.fixture_id}
                className={`bg-amber-600 text-ink rounded p-4 flex flex-wrap items-center justify-between gap-3 ${
                  fixtureLive ? 'ring-2 ring-red-600' : ''
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  {off && (
                    <span className="rounded bg-red-700 text-white text-sm font-black tracking-wide px-3 py-1.5">
                      POSTPONED
                    </span>
                  )}

                  <div className={off ? 'opacity-50' : ''}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-sm font-bold ${
                          f.is_home
                            ? 'bg-pitch text-white'
                            : 'bg-ink text-white'
                        }`}
                      >
                        {f.is_home ? 'Home' : 'Away'}
                      </span>

                      {fixtureLive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600 text-white text-xs font-bold">
                          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                          LIVE · {getMatchClock(f.match_date, now)}
                        </span>
                      )}
                    </div>

                    <h2 className="text-2xl mt-1">
                      {f.opponent}
                      {fixtureLive && hasScore && (
                        <span className="ml-2 text-lg font-black text-pitch">
                          ({f.is_home
                            ? `${f.our_score} - ${f.opponent_score}`
                            : `${f.opponent_score} - ${f.our_score}`})
                        </span>
                      )}
                    </h2>

                    <p className={off ? 'line-through' : ''}>
                      {dt(f.match_date)} · {f.competition}
                    </p>

                    <a
                      className="inline-flex items-center gap-1 underline"
                      target="_blank"
                      rel="noopener noreferrer"
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        f.venue || ''
                      )}`}
                    >
                      <MapPin size={16} />
                      {f.venue}
                    </a>

                    {fixtureLive && (f.live_updates || f.scorers_summary) && (
                      <p className="mt-2 text-sm bg-gold/20 rounded px-2.5 py-1.5 font-medium">
                        {f.live_updates || f.scorers_summary}
                      </p>
                    )}

                    {f.video_url && (
                      <div className="mt-2">
                        <HighlightsButton f={f} />
                      </div>
                    )}
                  </div>
                </div>

                {off ? (
                  <p className="text-sm font-bold text-ink/70">
                    New date to be announced
                  </p>
                ) : (
                  f.is_home && (
                    <div className="flex flex-wrap gap-2">
                      <a className="btn" href="tel:+254700000000">
                        Get tickets
                      </a>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Results */}
      {tab === 'results' && (
        <div className="space-y-3">
          {results.length === 0 && (
            <p>No match results available yet.</p>
          )}

          {results.map((f) => (
            <div
              key={f.fixture_id}
              className="bg-green-900 ring-1 ring-white/10 rounded p-4"
            >
              <h2 className="text-2xl">
                {f.is_home
                  ? `Us ${f.our_score} - ${f.opponent_score} ${f.opponent}`
                  : `${f.opponent} ${f.opponent_score} - ${f.our_score} Us`}
              </h2>

              <p className="text-sm">
                {dt(f.match_date)} · {f.competition}
              </p>

              <p className="mt-1">{f.scorers_summary}</p>

              <Vid src={f.video_url} />

              <div className="mt-2 flex flex-wrap items-center gap-3">
                <WatchButton f={f} replay />

                {f.match_report && (
                  <button
                    type="button"
                    className="underline font-bold"
                    onClick={() =>
                      setOpen(
                        open === f.fixture_id
                          ? null
                          : f.fixture_id
                      )
                    }
                  >
                    {open === f.fixture_id
                      ? 'Hide report'
                      : 'Match report'}
                  </button>
                )}
              </div>

              {open === f.fixture_id && (
                <p className="mt-2 whitespace-pre-line">
                  {f.match_report}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'highlights' && <HighlightsLibrary />}

      {/* Standings */}
      {tab === 'standings' && (
        <StandingsTable rows={standings} />
      )}

      {/* Upcoming events (from Admin > Scheduled Events) */}
      {tab === 'events' && <EventsTab events={events} />}
    </div>
    </div>
  );
}