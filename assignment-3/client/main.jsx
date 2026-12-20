import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CATEGORIES, HUB_BY_ID, HUBS, pktDate } from '../shared/constants.js';
import { request, useResource } from './api.js';
import { closed, DriveCard, DriveForm, hubOptions, Message, needs, number, PledgeForm, Select, State } from './components.jsx';
import './styles.css';

const pages = { drives: 'Donation drives', pledges: 'My pledges', hubs: 'Collection hubs', coordinator: 'Coordinator desk' };

function Brand({ href }) {
  return <a href={href} className="brand" aria-label="AMANAT home">Amanat<span aria-hidden="true" /></a>;
}

function Login({ onSignIn }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signIn(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      onSignIn(await request('/auth/login', { method: 'POST', data }));
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="login-page">
    <header className="login-header shell"><Brand href="#" /><span>Twin Cities donation drive registry</span></header>
    <main className="login-layout shell">
      <section className="login-panel" aria-labelledby="login-title">
        <p className="eyebrow">Community donation drive manager</p>
        <h1 id="login-title">Sign in to AMANAT</h1>
        <p className="muted">Find a drive, pledge what you can give, and follow your items from reservation to check-in.</p>
        <form className="stack" onSubmit={signIn}>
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

function Header({ user, section, onSignOut }) {
  const [pending, setPending] = useState(false);
  async function signOut() {
    setPending(true);
    try { await onSignOut(); } finally { setPending(false); }
  }
  return <header className="site-header">
    <div className="masthead shell">
      <div className="identity"><Brand href="#drives" /><span>Community donation drive manager</span></div>
      <div className="session-controls">
        <span><strong>{user.name}</strong><small>{user.role}</small></span>
        <button className="button secondary" onClick={signOut} disabled={pending}>{pending ? 'Signing out…' : 'Sign out'}</button>
      </div>
    </div>
    <nav className="main-nav shell" aria-label="Main navigation">
      {Object.entries(pages).filter(([key]) => key !== 'coordinator' || user.role === 'coordinator').map(([key, label]) =>
        <a href={'#' + key} aria-current={section === key ? 'page' : undefined} key={key}>{label}</a>)}
    </nav>
  </header>;
}

function DonationDrives({ drives, onPledge }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [hub, setHub] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(true);
  const visible = drives.filter(drive =>
    (!onlyOpen || !closed(drive)) && (!category || drive.category === category) && (!hub || drive.hub === hub)
    && [drive.id, drive.title, drive.qualityRule, HUB_BY_ID[drive.hub].name].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const active = drives.filter(drive => !closed(drive) && needs(drive)).length;
  const pledged = drives.reduce((total, drive) => total + drive.pledgedUnits, 0);
  const received = drives.reduce((total, drive) => total + drive.receivedUnits, 0);
  function clear() {
    setSearch('');
    setCategory('');
    setHub('');
    setOnlyOpen(false);
  }
  return <>
    <section className="hero">
      <div>
        <p className="eyebrow">Islamabad &amp; Rawalpindi</p>
        <h1>Find a cause.<br />Make a pledge.</h1>
        <p>See what each community drive needs and reserve a drop-off window at its collection hub.</p>
        <a href="#find-drives" className="button hero-action">Browse drives <span aria-hidden="true">↓</span></a>
      </div>
      <img src="/images/islamabad-volunteers-1200.webp" alt="Volunteers sorting quilts and clothing in Islamabad." />
    </section>
    <section className="summary" aria-label="Registry totals">
      <div><span>Drives still in need</span><strong>{number(active)}</strong></div>
      <div><span>Units pledged</span><strong>{number(pledged)}</strong></div>
      <div><span>Units checked in</span><strong>{number(received)}</strong></div>
      <div><span>Collection hubs</span><strong>{HUBS.length}</strong></div>
    </section>
    <section id="find-drives" aria-labelledby="drives-title">
      <div className="section-title"><div><p className="eyebrow">Donation registry</p><h2 id="drives-title">Browse donation drives</h2></div>
        <p aria-live="polite">{visible.length} of {drives.length} drives</p></div>
      <div className="filters">
        <label>Search drives<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Title, reference or hub" /></label>
        <label>Category<Select value={category} onChange={event => setCategory(event.target.value)} options={[{ value: '', label: 'All categories' }, ...CATEGORIES]} /></label>
        <label>Hub<Select value={hub} onChange={event => setHub(event.target.value)} options={hubOptions} /></label>
        <label className="check"><input type="checkbox" checked={onlyOpen} onChange={event => setOnlyOpen(event.target.checked)} /> Hide closed drives</label>
      </div>
      {visible.length ? <div className="card-grid">{visible.map(drive => <DriveCard key={drive.id} drive={drive} onPledge={onPledge} />)}</div>
        : <div className="empty"><h3>No matching drives</h3><p>Try a different search or clear the filters.</p><button className="button secondary" onClick={clear}>Clear filters</button></div>}
    </section>
  </>;
}

function Modal({ title, onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return <dialog ref={dialog} aria-labelledby="modal-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="dialog-heading"><h2 id="modal-title">{title}</h2><button type="button" className="button secondary" onClick={onClose}>Close</button></div>
    {children}
  </dialog>;
}

function Receipt({ drive, pledge }) {
  return <section className="receipt" aria-label="Pledge receipt">
    <p className="eyebrow">AMANAT pledge record</p>
    <h3>{pledge.id}</h3>
    <dl>
      <dt>Drive</dt><dd>{drive.title}</dd>
      <dt>Donor</dt><dd>{pledge.name}</dd>
      <dt>Quantity</dt><dd>{number(pledge.quantity)} {drive.unitName}</dd>
      <dt>Weight</dt><dd>{number(pledge.quantity * drive.unitWeightKg)} kg</dd>
      <dt>Hub</dt><dd>{HUB_BY_ID[pledge.hub].name}</dd>
      <dt>Collection</dt><dd>{pledge.date} · {pledge.slot} PKT</dd>
      <dt>Status</dt><dd>{pledge.status}</dd>
      {pledge.receivedAt && <><dt>Checked in</dt><dd>{new Date(pledge.receivedAt).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' })} PKT</dd></>}
    </dl>
    <p className="muted">Classroom demonstration. No real collection is arranged.</p>
    <button className="button secondary hide-in-print" onClick={() => window.print()}>Print receipt</button>
  </section>;
}

function Pledges({ drives, revision, onEdit, onReceipt, onRevoke }) {
  const [retry, setRetry] = useState(0);
  const records = useResource('/pledges', revision + retry);
  const byId = new Map(drives.map(drive => [drive.id, drive]));
  return <section className="interior" aria-labelledby="pledges-title">
    <div className="section-title"><div><p className="eyebrow">Your donations</p><h1 id="pledges-title">My pledges</h1></div><a className="button secondary" href="#drives">Browse drives</a></div>
    <State resource={records} onRetry={() => setRetry(value => value + 1)}>{({ pledges }) =>
      pledges.length ? <div className="record-list">{pledges.map(pledge => {
        const drive = byId.get(pledge.driveId);
        if (!drive) return null;
        return <article className="record" key={pledge.id}>
          <div><span className="reference">{pledge.id}</span><h2>{drive.title}</h2>
            <p>{pledge.quantity} {drive.unitName} · {pledge.date} · {pledge.slot} PKT</p><p className="muted">{HUB_BY_ID[pledge.hub].name}</p></div>
          <div className="record-actions"><span className={'pill ' + pledge.status}>{pledge.status}</span>
            <button className="button secondary" onClick={() => onReceipt(drive, pledge)}>View receipt</button>
            {pledge.status === 'reserved' && <>
              {!closed(drive) && <button className="button secondary" onClick={() => onEdit(drive, pledge)}>Edit</button>}
              <button className="button danger" onClick={() => onRevoke(drive, pledge)}>Revoke</button>
            </>}
          </div>
        </article>;
      })}</div> : <div className="empty"><h3>No pledges yet</h3><p>Choose a drive and reserve a collection window to get started.</p><a href="#drives" className="button primary">Find a drive</a></div>
    }</State>
  </section>;
}

function CollectionHubs({ revision }) {
  const [hub, setHub] = useState(HUBS[0].id);
  const [date, setDate] = useState(pktDate(1));
  const [retry, setRetry] = useState(0);
  const result = useResource(date ? '/hubs/' + hub + '/windows?date=' + date : null, revision + retry);
  return <section className="interior" aria-labelledby="hubs-title">
    <div className="section-title"><div><p className="eyebrow">Islamabad &amp; Rawalpindi</p><h1 id="hubs-title">Collection hubs</h1></div></div>
    <div className="hub-grid" role="group" aria-label="Choose a collection hub">{HUBS.map(item =>
      <button className="hub-card" key={item.id} aria-pressed={hub === item.id} onClick={() => setHub(item.id)}>
        <span className="eyebrow">{item.area}</span><strong>{item.name}</strong><span>{item.coordinator}</span>
      </button>)}</div>
    <div className="stack form-card"><h2>{HUB_BY_ID[hub].name}</h2>
      <label>Collection date<input type="date" min={pktDate()} max={pktDate(365)} value={date} onChange={event => setDate(event.target.value)} /></label>
      {date && <State resource={result} onRetry={() => setRetry(value => value + 1)}>{({ windows }) =>
        <ul className="windows">{windows.map(window => <li key={window.slot}><span>{window.slot} PKT</span><strong>{window.past ? 'Passed' : window.booked + ' / ' + window.capacity + ' booked'}</strong></li>)}</ul>
      }</State>}
    </div>
  </section>;
}

function Coordinator({ drives, revision, mutate, onSave }) {
  const [hub, setHub] = useState('');
  const [status, setStatus] = useState('reserved');
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const queue = useResource('/check-ins' + (hub ? '?hub=' + hub : ''), revision + retry);
  const byId = new Map(drives.map(drive => [drive.id, drive]));
  async function receive(pledge) {
    setPending(pledge.id);
    setError('');
    try {
      await mutate('/check-ins/' + pledge.id, 'PATCH', { status: 'received' });
      onSave(pledge.id + ' was checked in. The donor can now see it as received.');
      setStatus('received');
    } catch (cause) {
      setError(cause.message);
    } finally {
      setPending('');
    }
  }
  return <section className="interior" aria-labelledby="desk-title">
    <div className="section-title"><div><p className="eyebrow">Coordinator desk</p><h1 id="desk-title">Collection check-in</h1></div></div>
    <p>Mark pledged items as received when they arrive. The donor’s receipt updates with the check-in time.</p>
    <div className="filters compact">
      <label>Collection hub<Select value={hub} onChange={event => setHub(event.target.value)} options={hubOptions} /></label>
      <label>Status<Select value={status} onChange={event => setStatus(event.target.value)} options={[
        { value: 'reserved', label: 'Awaiting collection' }, { value: 'received', label: 'Received' },
      ]} /></label>
    </div>
    {error && <Message kind="error">{error}</Message>}
    <State resource={queue} onRetry={() => setRetry(value => value + 1)}>{({ queue: entries }) => {
      const visible = entries.filter(item => item.status === status);
      return visible.length ? <div className="record-list">{visible.map(pledge => <article className="record" key={pledge.id}>
        <div><span className="reference">{pledge.id}</span>
          <h2>{byId.get(pledge.driveId)?.title}</h2>
          <p>{pledge.name} · {pledge.quantity} {byId.get(pledge.driveId)?.unitName} · {HUB_BY_ID[pledge.hub].name}</p>
          <p className="muted">{pledge.date} · {pledge.slot} PKT</p></div>
        <div className="record-actions">{pledge.status === 'received' ? <span className="pill received">Received</span>
          : <button className="button primary" disabled={Boolean(pending)} onClick={() => receive(pledge)}>{pending === pledge.id ? 'Checking in…' : 'Mark as received'}</button>}</div>
      </article>)}</div> : <div className="empty"><h3>No {status === 'received' ? 'received pledges' : 'pledges awaiting check-in'}</h3><p>New bookings show up here once a donor reserves a slot.</p></div>;
    }}</State>
    <details className="register"><summary>Register a new drive</summary><DriveForm mutate={mutate} onSave={onSave} /></details>
  </section>;
}

function Workspace({ session, onSignOut, onExpire }) {
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [overlay, setOverlay] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const [hash, setHash] = useState(location.hash.slice(1));
  const data = useResource('/drives', revision);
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
  useEffect(() => {
    function expired() { onExpire(); }
    window.addEventListener('amanat-expired', expired);
    return () => window.removeEventListener('amanat-expired', expired);
  }, [onExpire]);
  const section = Object.hasOwn(pages, hash) && (hash !== 'coordinator' || session.user.role === 'coordinator') ? hash : 'drives';
  const close = () => { if (!revoking) setOverlay(null); };
  const mutate = (path, method, body) => request(path, { method, data: body, csrf: session.csrf });
  function update(label) {
    setNotice(label);
    setError('');
    setRevision(value => value + 1);
  }
  async function revoke() {
    setRevoking(true);
    try {
      await mutate('/pledges/' + overlay.pledge.id, 'DELETE');
      update('Pledge revoked. Its window is available again.');
      setOverlay(null);
    } catch (cause) {
      update('');
      setOverlay(null);
      setError(cause.message);
    } finally {
      setRevoking(false);
    }
  }
  return <>
    <a href="#main" className="skip-link">Skip to main content</a>
    <Header user={session.user} section={section} onSignOut={async () => {
      try { await mutate('/auth/logout', 'POST', {}); onSignOut(); } catch (cause) { setError(cause.message); }
    }} />
    <main className="shell workspace" id="main">
      {notice && <Message kind="success">{notice}</Message>}
      {error && <Message kind="error">{error}</Message>}
      <State resource={data} onRetry={() => setRevision(value => value + 1)}>{({ drives }) => {
        if (section === 'pledges') return <Pledges drives={drives} revision={revision}
          onEdit={(drive, pledge) => setOverlay({ mode: 'pledge', drive, pledge })}
          onReceipt={(drive, pledge) => setOverlay({ mode: 'receipt', drive, pledge })}
          onRevoke={(drive, pledge) => setOverlay({ mode: 'revoke', drive, pledge })} />;
        if (section === 'hubs') return <CollectionHubs revision={revision} />;
        if (section === 'coordinator') return <Coordinator drives={drives} revision={revision} mutate={mutate} onSave={update} />;
        return <DonationDrives drives={drives} onPledge={drive => setOverlay({ mode: 'pledge', drive })} />;
      }}</State>
      {overlay?.mode === 'pledge' && <Modal title={overlay.pledge ? 'Edit pledge' : overlay.drive.title} onClose={close}>
        <PledgeForm drive={overlay.drive} pledge={overlay.pledge} revision={revision}
          mutate={mutate} onCancel={close} onSave={pledge => {
            update(overlay.pledge ? 'Pledge updated.' : 'Pledge reserved.');
            setOverlay({ mode: 'receipt', drive: overlay.drive, pledge });
          }} />
      </Modal>}
      {overlay?.mode === 'receipt' && <Modal title="Pledge receipt" onClose={close}><Receipt drive={overlay.drive} pledge={overlay.pledge} /></Modal>}
      {overlay?.mode === 'revoke' && <Modal title="Revoke pledge?" onClose={close}>
        <div className="form-card stack"><p>Revoking {overlay.pledge.id} releases the reserved collection window.</p>
          <div className="actions"><button className="button danger" onClick={revoke} disabled={revoking}>{revoking ? 'Revoking…' : 'Revoke pledge'}</button>
            <button className="button secondary" onClick={close} disabled={revoking}>Cancel</button></div>
        </div>
      </Modal>}
    </main>
    <footer className="shell footer"><span>AMANAT · Twin Cities</span><span>Classroom demonstration</span></footer>
  </>;
}

function App() {
  const [session, setSession] = useState(undefined);
  const [retry, setRetry] = useState(0);
  const initial = useResource(session === undefined ? '/auth/session' : null, retry);
  const current = session ?? (initial.data || null);
  if (session === undefined && (initial.loading || initial.error)) {
    return <main className="shell entry-status"><State resource={initial} onRetry={() => setRetry(value => value + 1)}>{() => null}</State></main>;
  }
  if (!current?.user) return <Login onSignIn={value => { location.hash = 'drives'; setSession(value); }} />;
  return <Workspace session={current} onSignOut={() => setSession({ user: null })} onExpire={() => setSession({ user: null })} />;
}

createRoot(document.getElementById('root')).render(<App />);
