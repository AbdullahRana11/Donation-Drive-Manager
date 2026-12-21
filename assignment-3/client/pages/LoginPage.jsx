import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { request } from '../api.js';
import { Brand, Message } from '../components/Feedback.jsx';
import { useSession } from '../context/SessionContext.jsx';

export function LoginPage() {
  const { user, signIn } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const from = location.state?.from || '/drives';
  const nextState = location.state?.pledgeDriveId ? { pledgeDriveId: location.state.pledgeDriveId } : undefined;
  const registering = mode === 'register';

  if (user) return <Navigate to={from} replace state={nextState} />;

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const endpoint = registering ? '/auth/register' : '/auth/login';
      const result = await request(endpoint, { method: 'POST', data });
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
        <h1 id="login-title">{registering ? 'Create donor account' : 'Sign in to AMANAT'}</h1>
        <p className="muted">{registering
          ? 'Register as a donor to pledge items, request bulk pickups, and track check-ins.'
          : 'Find a drive, pledge what you can give, and follow your items from reservation to check-in.'}</p>
        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button type="button" role="tab" aria-selected={!registering}
            className={'auth-tab' + (!registering ? ' active' : '')} onClick={() => switchMode('login')}>
            Sign in
          </button>
          <button type="button" role="tab" aria-selected={registering}
            className={'auth-tab' + (registering ? ' active' : '')} onClick={() => switchMode('register')}>
            Create donor account
          </button>
        </div>
        <form className="stack" onSubmit={submit}>
          {registering && (
            <label>Full name<input name="name" type="text" required minLength="2" maxLength="80" autoComplete="name" placeholder="Ayesha Khan" /></label>
          )}
          <label>Email<input name="email" type="email" required autoComplete="username" maxLength="160" placeholder="donor@example.com" /></label>
          <label>Password
            <input name="password" type="password" required minLength={registering ? 10 : undefined} maxLength="128"
              autoComplete={registering ? 'new-password' : 'current-password'}
              placeholder={registering ? 'At least 10 characters' : ''} />
          </label>
          {error && <Message kind="error">{error}</Message>}
          <button className="button primary login-submit" disabled={busy}>
            {busy ? (registering ? 'Creating account…' : 'Signing in…') : (registering ? 'Create donor account' : 'Sign in')}
            <span aria-hidden="true">→</span>
          </button>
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
