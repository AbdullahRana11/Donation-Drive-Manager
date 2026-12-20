import { useState } from 'react';
import { useSession } from '../context/SessionContext.jsx';
import { Brand } from './Feedback.jsx';

export const pages = { drives: 'Donation drives', pledges: 'My pledges', hubs: 'Collection hubs', coordinator: 'Coordinator desk' };

export function Header({ section }) {
  const { user, signOut } = useSession();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    try { await signOut(); } finally { setPending(false); }
  }

  return <header className="site-header">
    <div className="masthead shell">
      <div className="identity"><Brand href="#drives" /><span>Community donation drive manager</span></div>
      <div className="session-controls">
        <span><strong>{user.name}</strong><small>{user.role}</small></span>
        <button className="button secondary" onClick={handleSignOut} disabled={pending}>{pending ? 'Signing out…' : 'Sign out'}</button>
      </div>
    </div>
    <nav className="main-nav shell" aria-label="Main navigation">
      {Object.entries(pages).filter(([key]) => key !== 'coordinator' || user.role === 'coordinator').map(([key, label]) =>
        <a href={'#' + key} aria-current={section === key ? 'page' : undefined} key={key}>{label}</a>)}
    </nav>
  </header>;
}
