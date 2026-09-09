import React, { useState } from 'react';
import { api } from '../api.js';

export default function SignIn({ onSignedIn, notice }) {
  const [email, setEmail] = useState('s01@example.com');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onSignedIn(await api('POST', '/api/login', { email }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="narrow">
      <h1>Toolshed staff portal</h1>
      <form onSubmit={submit} className="card">
        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
        </label>
        <p className="hint">Demo sign-in: there is no password. Staff accounts are s01@example.com to s03@example.com.</p>
        {notice && <p className="error" role="alert">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
    </main>
  );
}
