import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from '../api.js';

// Keeps search engines away from admin pages
export function useNoIndex() {
  useEffect(() => {
    const m = document.createElement('meta');
    m.name = 'robots'; m.content = 'noindex, nofollow';
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
}

// Wraps every /admin/* page: no verified session (password + email code), no dashboard.
export default function AdminGuard({ children }) {
  useNoIndex();
  const { pathname } = useLocation();
  const [state, setState] = useState('checking');   // checking | ok | out

  useEffect(() => {
    let live = true;
    api('/admin/auth/session').then(() => live && setState('ok')).catch(() => live && setState('out'));
    return () => { live = false; };
  }, [pathname]);

  if (state === 'out') return <Navigate to="/admin-login" replace />;
  if (state === 'checking') return <div className="grid min-h-[60vh] place-items-center bg-green-950 text-white"><p role="status">Checking your session...</p></div>;
  return children;
}