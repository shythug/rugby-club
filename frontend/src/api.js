import { useEffect, useState } from 'react';

// The admin session lives in an HttpOnly cookie that the browser sends by itself. JavaScript can never read it,
// so there is no token in localStorage to steal. (Kept only so older imports do not break.)
export const getToken = () => null;

const goToLogin = () => { window.location.assign('/admin-login?expired=1'); return new Promise(() => {}); };

export async function api(path, { method = 'GET', body, admin } = {}) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && admin) return goToLogin();   // session ended: back to the sign-in page
  if (!res.ok) {
    const err = new Error(data.error || (res.status >= 500 ? 'The server could not be reached or is misconfigured. Check the backend terminal.' : 'Request failed'));
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}

export function useApi(path, fallback = []) {
  const [data, setData] = useState(fallback);
  useEffect(() => { api(path).then(setData).catch(() => {}); }, [path]);
  return data;
}

export const kes = n => 'KES ' + Number(n).toLocaleString('en-KE');
export const dt = d => new Date(d).toLocaleString('en-KE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export async function uploadFile(file) {
  const fd = new FormData(); fd.append('file', file);
  const res = await fetch('/api/admin/upload', { method: 'POST', credentials: 'same-origin', body: fd });
  if (res.status === 401) return goToLogin();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  return data;
}

export const isVideo = u => /\.(mp4|webm|mov)$/i.test(u || '');

// ---- Scheduled events: one shared loader so the bell, the home panel and the Matches tab always agree ----
let eventsCache = [];
let eventsTimer = null;
const eventListeners = new Set();

const loadEvents = () => api('/events')
  .then(d => { if (Array.isArray(d)) { eventsCache = d; eventListeners.forEach(fn => fn()); } })
  .catch(() => {});

const onStorage = e => { if (e.key === 'events-changed') loadEvents(); }; // admin changed an event in another browser tab

// Call after an event is saved or deleted in the admin: refreshes the bell right away (this tab and other tabs)
export const notifyEventsChanged = () => {
  loadEvents();
  try { localStorage.setItem('events-changed', String(Date.now())); } catch { /* storage unavailable */ }
};

// The server only sends events inside the 14-day window. This re-checks every 15 seconds, when you come back
// to the window, and straight after the admin saves, so the bell number updates by itself.
export function useUpcomingEvents() {
  const [, force] = useState(0);
  useEffect(() => {
    const rerender = () => force(n => n + 1);
    eventListeners.add(rerender);
    if (eventListeners.size === 1) {
      loadEvents();
      eventsTimer = setInterval(loadEvents, 15000);
      window.addEventListener('focus', loadEvents);
      window.addEventListener('storage', onStorage);
    }
    const clock = setInterval(rerender, 10000); // drops an event the moment its start time passes
    return () => {
      eventListeners.delete(rerender);
      clearInterval(clock);
      if (eventListeners.size === 0) {
        clearInterval(eventsTimer); eventsTimer = null;
        window.removeEventListener('focus', loadEvents);
        window.removeEventListener('storage', onStorage);
      }
    };
  }, []);
  return eventsCache.filter(e => new Date(e.event_date).getTime() > Date.now());
}