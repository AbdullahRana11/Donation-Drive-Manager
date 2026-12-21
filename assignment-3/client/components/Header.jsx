import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../context/SessionContext.jsx';
import { Brand } from './Feedback.jsx';

export function Header() {
  const { user, signOut } = useSession();
  const [pending, setPending] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  async function handleSignOut() {
    setPending(true);
    try {
      await signOut();
      navigate('/drives');
    } finally {
      setPending(false);
    }
  }

  return <header className="site-header">
    <div className="masthead shell">
      <div className="identity"><Brand to="/drives" /><span>Community donation drive manager</span></div>
      <div className="session-controls">
        {user ? <>
          <span><strong>{user.name}</strong><small>{user.role}</small></span>
          <button className="button secondary" onClick={handleSignOut} disabled={pending}>{pending ? 'Signing out…' : 'Sign out'}</button>
        </> : <Link className="button primary" to="/login" state={{ from: location.pathname }}>Sign in</Link>}
      </div>
    </div>
    <nav className="main-nav shell" aria-label="Main navigation">
      <NavLink to="/drives">Donation drives</NavLink>
      {user && <NavLink to="/pledges">My pledges</NavLink>}
      {user && <NavLink to="/pickups">Pickups</NavLink>}
      <NavLink to="/hubs">Collection hubs</NavLink>
      {user?.role === 'coordinator' && <NavLink to="/coordinator">Coordinator desk</NavLink>}
    </nav>
  </header>;
}
