import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Message, State } from './components/Feedback.jsx';
import { Header } from './components/Header.jsx';
import { SessionProvider, useSession } from './context/SessionContext.jsx';
import { CoordinatorPage } from './pages/CoordinatorPage.jsx';
import { DrivesPage } from './pages/DrivesPage.jsx';
import { HubsPage } from './pages/HubsPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { PickupsPage } from './pages/PickupsPage.jsx';
import { PledgesPage } from './pages/PledgesPage.jsx';
import './styles.css';

function RequireAuth({ role, children }) {
  const { user } = useSession();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role && user.role !== role) return <Navigate to="/drives" replace />;
  return children;
}

function Layout() {
  const { notice, pageError, setPageError } = useSession();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    setPageError('');
  }, [pathname, setPageError]);

  return <>
    <a href="#main" className="skip-link">Skip to main content</a>
    <Header />
    <main className="shell workspace" id="main">
      {notice && <Message kind="success">{notice}</Message>}
      {pageError && <Message kind="error">{pageError}</Message>}
      <Outlet />
    </main>
    <footer className="shell footer"><span>AMANAT · Twin Cities</span><span>Classroom demonstration</span></footer>
  </>;
}

function App() {
  const { initial, loading } = useSession();
  if (loading) {
    return <main className="shell entry-status"><State resource={initial}>{() => null}</State></main>;
  }
  return <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<Layout />}>
      <Route path="/" element={<Navigate to="/drives" replace />} />
      <Route path="/drives" element={<DrivesPage />} />
      <Route path="/hubs" element={<HubsPage />} />
      <Route path="/pledges" element={<RequireAuth><PledgesPage /></RequireAuth>} />
      <Route path="/pickups" element={<RequireAuth><PickupsPage /></RequireAuth>} />
      <Route path="/coordinator" element={<RequireAuth role="coordinator"><CoordinatorPage /></RequireAuth>} />
      <Route path="*" element={<Navigate to="/drives" replace />} />
    </Route>
  </Routes>;
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter><SessionProvider><App /></SessionProvider></BrowserRouter>,
);
