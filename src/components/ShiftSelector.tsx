import React, { useState } from 'react';
import { authService, Shift, AuthUser } from '../services/auth';

interface ShiftSelectorProps {
  onAuthed?: (user: AuthUser | null) => void;
}

const SHIFTS: Array<{ value: Shift; label: string }> = [
  { value: '00-08', label: 'Night (00-08)' },
  { value: '08-16', label: 'Morning (08-16)' },
  { value: '16-24', label: 'Evening (16-24)' },
];

/**
 * Lightweight shift login: pick controller id + shift window, authenticate.
 * Shows the active session (user + shift) and a logout button once authed.
 */
const ShiftSelector: React.FC<ShiftSelectorProps> = ({ onAuthed }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const token = authService.getToken();
    return token ? null : null; // resolved in effect below
  });
  const [userId, setUserId] = useState('ctrl.night');
  const [password, setPassword] = useState('night123');
  const [shift, setShift] = useState<Shift>('00-08');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (authService.getToken()) {
      authService.me().then(setUser).catch(() => setUser(null));
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { user: u } = await authService.login(userId, password, shift);
      setUser(u);
      onAuthed?.(u);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    authService.logout();
    setUser(null);
    onAuthed?.(null);
  };

  if (user) {
    return (
      <div className="flex items-center gap-3 px-3 py-1.5 bg-slate-800 rounded-lg border border-slate-700">
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-black uppercase tracking-widest text-emerald-400">On Duty</span>
          <span className="text-xs font-black text-white">{user.userId}</span>
          <span className="text-[9px] font-bold px-2 py-0.5 bg-indigo-600/30 text-indigo-300 rounded uppercase">{user.shift}</span>
        </div>
        <button onClick={handleLogout} className="text-[9px] font-black uppercase text-slate-400 hover:text-rose-400 transition-colors">
          End Shift
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleLogin} className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 rounded-lg border border-slate-700">
      <input
        value={userId}
        onChange={e => setUserId(e.target.value)}
        placeholder="Controller ID"
        className="w-28 bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs font-bold text-white outline-none focus:border-indigo-500"
      />
      <input
        value={password}
        onChange={e => setPassword(e.target.value)}
        type="password"
        placeholder="Password"
        className="w-24 bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs font-bold text-white outline-none focus:border-indigo-500"
      />
      <select
        value={shift}
        onChange={e => setShift(e.target.value as Shift)}
        className="bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs font-bold text-white outline-none focus:border-indigo-500"
      >
        {SHIFTS.map(s => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>
      <button
        type="submit"
        disabled={busy}
        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded text-[10px] font-black uppercase tracking-widest text-white transition-colors"
      >
        {busy ? 'Auth…' : 'Login'}
      </button>
      {error && <span className="text-[9px] font-bold text-rose-400 max-w-[180px] truncate">{error}</span>}
    </form>
  );
};

export default ShiftSelector;
