import { Router } from 'express';
import { pool } from '../db.js';
import { uploadHandler } from '../upload.js';
import { requireAdmin } from '../auth/routes.js';

const r = Router();

// Sign-in (password + email code) now lives in src/auth/routes.js. server.js already puts requireAdmin in front of this file.
// Safety net: if this router is ever mounted without it, anonymous requests are still refused (req.admin is set by requireAdmin).
r.use((req, res, next) => (req.admin ? next() : requireAdmin(req, res, next)));

const RES = {
  fixtures: { pk: 'fixture_id', cols: ['opponent','is_home','match_date','venue','competition','our_score','opponent_score','scorers_summary','match_report','video_url','stream_url','live_updates','team_sheet','status'] },
  events: { table: 'club_events', pk: 'event_id', cols: ['title','opponent','is_home','event_date','venue','competition','description','stream_url'] },
  players: { pk: 'player_id', cols: ['full_name','position_group','specific_position','jersey_number','height_cm','weight_kg','appearances','tries','points','photo_url','sponsor_id'] },
  sponsors: { pk: 'sponsor_id', cols: ['name','tier','logo_url','video_url','tagline','description','website_url','active'] },
  standings: { pk: 'team_id', cols: ['team_name','is_our_team','played','won','drawn','lost','points_diff','bonus_points','total_points','form'] },
  news: { pk: 'news_id', cols: ['title','category','summary','content','image_url','video_url'] },
  products: { pk: 'product_id', cols: ['name','description','category','base_price','image_url','is_active'] },
  highlights: { pk: 'highlight_id', cols: ['fixture_id','title','video_url','thumbnail_url','description'] },
  variants: { table: 'product_variants', pk: 'variant_id', cols: ['product_id','size','stock_qty'] },
};
const val = v => v === '' ? null : (v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
const pick = (c, body) => c.cols.filter(k => body[k] !== undefined).map(k => [k, val(body[k])]);
const W = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(400).json({ error: e.sqlMessage || 'Could not save' }); });
// Only the resources listed in RES are allowed (own-property check, so names like "constructor" are refused)
const cfg = (req, res) => { const c = Object.hasOwn(RES, req.params.res) ? RES[req.params.res] : null; if (!c) res.sendStatus(404); return c; };

r.post('/upload', uploadHandler);
// only real web links may be saved as a livestream link
r.use('/fixtures', (req, res, next) => {
  const u = req.body && req.body.stream_url;
  if (['POST', 'PUT'].includes(req.method) && u && !/^https?:\/\//i.test(String(u).trim()))
    return res.status(400).json({ error: 'The livestream link must start with http:// or https://' });
  next();
});

r.use('/events', (req, res, next) => {
  const b = req.body || {};
  if (req.method === 'POST' && !String(b.title || '').trim()) return res.status(400).json({ error: 'Enter a title for the event' });
  if (req.method === 'POST' && !b.event_date) return res.status(400).json({ error: 'Choose the date and time of the event' });
  if (req.method === 'PUT' && b.event_date !== undefined && !b.event_date) return res.status(400).json({ error: 'Choose the date and time of the event' });
  next();
});
r.get('/orders', W(async (req, res) => {
  const [rows] = req.query.status
    ? await pool.query('SELECT * FROM orders WHERE status=? ORDER BY created_at DESC', [req.query.status])
    : await pool.query('SELECT * FROM orders ORDER BY created_at DESC');
  res.json(rows);
}));
r.post('/orders/:id/fulfill', W(async (req, res) => {
  const [u] = await pool.query("UPDATE orders SET status='FULFILLED' WHERE order_id=? AND status IN ('PAID','PAID_REVIEW')", [req.params.id]);
  res.json({ updated: u.affectedRows });
}));
r.get('/trials', W(async (_q, res) => res.json((await pool.query('SELECT * FROM trial_signups ORDER BY created_at DESC'))[0])));
// Approve a trial sign-up: add the player to the squad and mark the sign-up approved (one transaction)
r.post('/trials/:id/approve', W(async (req, res) => {
  const { fullName, positionGroup, specificPosition, jerseyNumber } = req.body || {};
  if (!fullName || !String(fullName).trim()) return res.status(400).json({ error: 'Enter the player name' });
  if (!['FORWARD', 'BACK'].includes(positionGroup)) return res.status(400).json({ error: 'Choose Forward or Back' });
  const jersey = jerseyNumber === '' || jerseyNumber == null ? null : Number(jerseyNumber);
  if (jersey !== null && (!Number.isInteger(jersey) || jersey < 1 || jersey > 99)) return res.status(400).json({ error: 'Jersey number must be a whole number from 1 to 99' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[t]] = await conn.query('SELECT * FROM trial_signups WHERE signup_id=? FOR UPDATE', [req.params.id]);
    if (!t) { await conn.rollback(); return res.status(404).json({ error: 'Sign-up not found' }); }
    if (t.status && t.status !== 'PENDING') { await conn.rollback(); return res.status(409).json({ error: 'This sign-up has already been reviewed' }); }
    if (jersey !== null) {
      const [dup] = await conn.query('SELECT full_name FROM players WHERE jersey_number=?', [jersey]);
      if (dup.length) { await conn.rollback(); return res.status(409).json({ error: `Jersey ${jersey} is already taken by ${dup[0].full_name}` }); }
    }
    const [ins] = await conn.query('INSERT INTO players(full_name,position_group,specific_position,jersey_number) VALUES(?,?,?,?)',
      [String(fullName).trim(), positionGroup, String(specificPosition || '').trim() || null, jersey]);
    await conn.query("UPDATE trial_signups SET status='APPROVED', player_id=?, reviewed_at=NOW() WHERE signup_id=?", [ins.insertId, t.signup_id]);
    await conn.commit();
    res.json({ ok: true, playerId: ins.insertId });
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}));

r.post('/trials/:id/reject', W(async (req, res) => {
  const [u] = await pool.query("UPDATE trial_signups SET status='REJECTED', reviewed_at=NOW() WHERE signup_id=? AND status='PENDING'", [req.params.id]);
  res.json({ updated: u.affectedRows });
}));

// Highlights archive: every highlight belongs to the fixture that produced it
r.use('/highlights', (req, res, next) => {
  if (['POST', 'PUT'].includes(req.method)) {
    const b = req.body || {};
    if (req.method === 'POST' && !b.fixture_id) return res.status(400).json({ error: 'Choose the match this highlight is from' });
    if (req.method === 'POST' && !String(b.title || '').trim()) return res.status(400).json({ error: 'Enter a title for the highlight' });
    if ((req.method === 'POST' || b.video_url !== undefined) && !String(b.video_url || '').trim()) return res.status(400).json({ error: 'Upload the highlight video' });
  }
  next();
});
r.get('/highlights', W(async (_q, res) => {
  const [rows] = await pool.query('SELECT h.*, f.opponent, f.is_home, f.match_date FROM highlights h JOIN fixtures f ON f.fixture_id=h.fixture_id ORDER BY f.match_date DESC, h.highlight_id DESC');
  res.json(rows);
}));
r.get('/:res', W(async (req, res) => {
  const c = cfg(req, res); if (!c) return;
  res.json((await pool.query(`SELECT * FROM ${c.table || req.params.res} ORDER BY ${c.pk} DESC`))[0]);
}));
r.post('/:res', W(async (req, res) => {
  const c = cfg(req, res); if (!c) return;
  const f = pick(c, req.body);
  const [i] = await pool.query(`INSERT INTO ${c.table || req.params.res}(${f.map(x => x[0]).join(',')}) VALUES(${f.map(() => '?').join(',')})`, f.map(x => x[1]));
  res.status(201).json({ id: i.insertId });
}));
r.put('/:res/:id', W(async (req, res) => {
  const c = cfg(req, res); if (!c) return;
  const f = pick(c, req.body);
  await pool.query(`UPDATE ${c.table || req.params.res} SET ${f.map(x => x[0] + '=?').join(',')} WHERE ${c.pk}=?`, [...f.map(x => x[1]), req.params.id]);
  res.json({ ok: true });
}));
r.delete('/:res/:id', W(async (req, res) => {
  const c = cfg(req, res); if (!c) return;
  await pool.query(`DELETE FROM ${c.table || req.params.res} WHERE ${c.pk}=?`, [req.params.id]);
  res.json({ ok: true });
}));
export default r;
