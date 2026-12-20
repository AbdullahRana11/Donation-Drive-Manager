import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { request } from '../api.js';
import { Brand, Message } from '../components/Feedback.jsx';
import { useSession } from '../context/SessionContext.jsx';

export function LoginPage() {
  const { user, signIn } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const from = location.state?.from || '/drives';
  const nextState = location.state?.pledgeDriveId ? { pledgeDriveId: location.state.pledgeDriveId } : undefined;

  if (user) return <Navigate to={from} replace state={nextState} />;

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const result = await request('/auth/login', { method: 'POST', data });
      signIn(result);
      navigate(from, { replace: true, state: nextState });
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="login-page">
    <header className="login-header shell"><Brand to="/drives" /><Link className="muted" to="/drives">Browse drives without signing in →</Link></header>
    <main className="login-layout shell">
      <section className="login-panel" aria-labelledby="login-title">
        <p className="eyebrow">Community donation drive manager</p>
        <h1 id="login-title">Sign in to AMANAT</h1>
        <p className="muted">Find a drive, pledge what you can give, and follow your items from reservation to check-in.</p>
        <form className="stack" onSubmit={submit}>
          <label>Email<input name="email" type="email" required autoComplete="username" maxLength="160" placeholder="donor@example.com" /></label>
          <label>Password<input name="password" type="password" required autoComplete="current-password" maxLength="128" /></label>
          {error && <Message kind="error">{error}</Message>}
          <button className="button primary login-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">→</span></button>
        </form>
        <aside className="demo-note">
          <h2>Classroom demo accounts</h2>
          <p><code>donor@example.com</code><br /><code>coordinator@example.com</code></p>
          <p>Use the password supplied for your demo account.</p>
        </aside>
      </section>
      <figure className="login-image">
        <img src="/images/rawalpindi-collection-1200.webp" alt="Volunteers arranging parcels at a collection point in Rawalpindi." />
        <figcaption><p className="eyebrow">Islamabad &amp; Rawalpindi</p><p>Local drives.<br />Coordinated giving.</p></figcaption>
      </figure>
    </main>
  </div>;
}
