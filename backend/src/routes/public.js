import { Router } from 'express';
import { pool } from '../db.js';
import { allow } from '../auth/rateLimit.js';
const r = Router();
const q = sql => async (_req, res) => { try { res.json((await pool.query(sql))[0]); } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); } };
r.get('/fixtures', q("SELECT * FROM fixtures WHERE status!='FINISHED' ORDER BY match_date ASC"));
r.get('/results', q("SELECT * FROM fixtures WHERE status='FINISHED' ORDER BY match_date DESC"));
r.get('/standings', q('SELECT * FROM standings ORDER BY total_points DESC, points_diff DESC'));
r.get('/players', q('SELECT p.*, s.name sponsor_name, s.logo_url sponsor_logo FROM players p LEFT JOIN sponsors s ON s.sponsor_id=p.sponsor_id ORDER BY jersey_number'));
r.get('/news', q('SELECT * FROM news ORDER BY published_at DESC LIMIT 30'));
r.get('/sponsors', q('SELECT * FROM sponsors WHERE active=1'));
r.get('/highlights', q('SELECT h.highlight_id,h.title,h.description,h.video_url,h.thumbnail_url,h.created_at,f.fixture_id,f.opponent,f.is_home,f.match_date,f.competition,f.venue,f.our_score,f.opponent_score FROM highlights h JOIN fixtures f ON f.fixture_id=h.fixture_id ORDER BY f.match_date DESC, h.highlight_id DESC'));
r.post('/trials', async (req, res) => {
  try {
    if (!(await allow([['TRIAL', 'IP', req.ip]]))) return res.status(429).json({ error: 'Too many sign-ups from this connection. Please try again later.' });
    const { fullName, age, phone, email, preferredPosition, previousClub } = req.body || {};
    if (!fullName || !age || !phone) return res.status(400).json({ error: 'Name, age and phone are required' });
    const years = Number(age);
    if (!Number.isInteger(years) || years < 5 || years > 99) return res.status(400).json({ error: 'Enter a valid age' });
    await pool.query('INSERT INTO trial_signups(full_name,age,phone,email,preferred_position,previous_club) VALUES(?,?,?,?,?,?)', [String(fullName).slice(0, 120), years, String(phone).slice(0, 20), email ? String(email).slice(0, 160) : null, preferredPosition ? String(preferredPosition).slice(0, 60) : null, previousClub ? String(previousClub).slice(0, 120) : null]);
    res.status(201).json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Could not save your sign-up right now. Please try again shortly.' });
  }
});
// Scheduled events are visible from 14 days before the event until the moment it starts
const EVENT_WINDOW_DAYS = 14;
r.get('/events', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM club_events ORDER BY event_date ASC');
    const now = Date.now(), win = EVENT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
    res.json(rows.filter(e => { const t = new Date(e.event_date).getTime(); return Number.isFinite(t) && now >= t - win && now < t; }));
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
export default r;
