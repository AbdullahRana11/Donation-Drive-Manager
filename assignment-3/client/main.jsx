import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Message, State } from './components/Feedback.jsx';
import { Header, pages } from './components/Header.jsx';
import { SessionProvider, useSession } from './context/SessionContext.jsx';
import { CoordinatorPage } from './pages/CoordinatorPage.jsx';
import { DrivesPage } from './pages/DrivesPage.jsx';
import { HubsPage } from './pages/HubsPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { PledgesPage } from './pages/PledgesPage.jsx';
import './styles.css';

function Workspace() {
  const { user, notice, pageError } = useSession();
  const [hash, setHash] = useState(location.hash.slice(1));

  useEffect(() => {
    const sync = () => {
      const next = location.hash.slice(1);
      if (Object.hasOwn(pages, next)) {
        setHash(next);
        window.scrollTo(0, 0);
      }
    };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const section = Object.hasOwn(pages, hash) && (hash !== 'coordinator' || user.role === 'coordinator') ? hash : 'drives';

  return <>
    <a href="#main" className="skip-link">Skip to main content</a>
    <Header section={section} />
    <main className="shell workspace" id="main">
      {notice && <Message kind="success">{notice}</Message>}
      {pageError && <Message kind="error">{pageError}</Message>}
      {section === 'pledges' ? <PledgesPage />
        : section === 'hubs' ? <HubsPage />
        : section === 'coordinator' ? <CoordinatorPage />
        : <DrivesPage />}
    </main>
    <footer className="shell footer"><span>AMANAT · Twin Cities</span><span>Classroom demonstration</span></footer>
  </>;
}

function App() {
  const { user, initial, loading } = useSession();
  if (loading) {
    return <main className="shell entry-status"><State resource={initial}>{() => null}</State></main>;
  }
  if (!user) return <LoginPage onSuccess={() => { location.hash = 'drives'; }} />;
  return <Workspace />;
}

createRoot(document.getElementById('root')).render(<SessionProvider><App /></SessionProvider>);
