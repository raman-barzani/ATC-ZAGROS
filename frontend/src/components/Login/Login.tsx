import { useState } from 'react';
import type { FormEvent } from 'react';

const POSITIONS = ['approach', 'tower', 'ground', 'supervisor', 'instructor', 'ops'];

interface Props {
  onLogin: (username: string, password: string, otp?: string) => void;
  error: string | null;
}

export function Login({ onLogin, error }: Props) {
  const [username, setUsername] = useState('tower');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await onLogin(username, password, otp);
    setBusy(false);
  }

  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <h1>ZAGROS</h1>
        <p className="muted">Erbil Terminal Control · ORER · training system</p>
        <label>
          Position
          <select id="username" value={username} onChange={(e) => setUsername(e.target.value)}>
            {POSITIONS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Password
          <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        </label>
        <label>
          MFA code (if enrolled)
          <input id="otp" inputMode="numeric" value={otp} onChange={(e) => setOtp(e.target.value)} />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={busy || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
