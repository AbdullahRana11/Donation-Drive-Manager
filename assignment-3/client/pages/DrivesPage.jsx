import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CATEGORIES, HUBS } from '../../shared/constants.js';
import { useResource } from '../api.js';
import { DriveCard } from '../components/DriveCard.jsx';
import { closed, hubOptions, Modal, number, Select, State } from '../components/Feedback.jsx';
import { PledgeForm } from '../components/PledgeForm.jsx';
import { Receipt } from '../components/Receipt.jsx';
import { useSession } from '../context/SessionContext.jsx';

export function DrivesPage() {
  const { user, revision, refresh } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [overlay, setOverlay] = useState(null);
  const [summary, setSummary] = useState(null);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const hub = searchParams.get('hub') || '';
  const onlyOpen = searchParams.get('onlyOpen') !== 'false';
  const page = Number.parseInt(searchParams.get('page') || '1', 10) || 1;

  const query = new URLSearchParams();
  if (q.trim()) query.set('q', q.trim());
  if (category) query.set('category', category);
  if (hub) query.set('hub', hub);
  if (onlyOpen) query.set('onlyOpen', 'true');
  query.set('page', String(page));

  const data = useResource('/drives?' + query.toString(), revision);
  const activeSummary = data.data?.summary || summary;

  useEffect(() => {
    if (data.data?.summary) setSummary(data.data.summary);
  }, [data.data?.summary]);

  useEffect(() => {
    if (!user || !location.state?.pledgeDriveId || !data.data?.drives) return;
    const match = data.data.drives.find(drive => drive.id === location.state.pledgeDriveId);
    if (match && !closed(match)) setOverlay({ mode: 'pledge', drive: match });
    navigate('/drives' + location.search, { replace: true, state: null });
  }, [user, location.state, location.search, data.data, navigate]);

  function updateParams(changes) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value === '' || value === null || value === undefined) next.delete(key);
      else next.set(key, String(value));
    }
    setSearchParams(next, { replace: true });
  }

  function startPledge(drive) {
    if (!user) return navigate('/login', { state: { from: '/drives' + location.search, pledgeDriveId: drive.id } });
    setOverlay({ mode: 'pledge', drive });
  }

  function clear() {
    setSearchParams({ onlyOpen: 'false', page: '1' }, { replace: true });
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
    {activeSummary && <section className="summary" aria-label="Registry totals">
      <div><span>Drives still in need</span><strong>{number(activeSummary.activeDrives)}</strong></div>
      <div><span>Units pledged</span><strong>{number(activeSummary.pledgedUnits)}</strong></div>
      <div><span>Units checked in</span><strong>{number(activeSummary.receivedUnits)}</strong></div>
      <div><span>Collection hubs</span><strong>{activeSummary.hubs ?? HUBS.length}</strong></div>
    </section>}
    <section id="find-drives" aria-labelledby="drives-title">
      <div className="section-title">
        <div><p className="eyebrow">Donation registry</p><h2 id="drives-title">Browse donation drives</h2></div>
        {data.data && <p aria-live="polite">{data.data.total} matching {data.data.total === 1 ? 'drive' : 'drives'}</p>}
      </div>
      <div className="filters">
        <label>Search drives
          <input type="search" value={q}
            onChange={event => updateParams({ q: event.target.value, page: 1 })}
            placeholder="Title, reference or hub" />
        </label>
        <label>Category
          <Select value={category}
            onChange={event => updateParams({ category: event.target.value, page: 1 })}
            options={[{ value: '', label: 'All categories' }, ...CATEGORIES]} />
        </label>
        <label>Hub
          <Select value={hub}
            onChange={event => updateParams({ hub: event.target.value, page: 1 })}
            options={hubOptions} />
        </label>
        <label className="check">
          <input type="checkbox" checked={onlyOpen}
            onChange={event => updateParams({ onlyOpen: event.target.checked ? 'true' : 'false', page: 1 })} />
          Hide closed drives
        </label>
      </div>
      <State resource={data}>{({ drives, page: currentPage, totalPages }) =>
        drives.length ? <>
          <div className="card-grid">{drives.map(drive => <DriveCard key={drive.id} drive={drive} onPledge={startPledge} />)}</div>
          {totalPages > 1 && <nav className="pagination" aria-label="Drive pages">
            <button type="button" className="button secondary" disabled={currentPage <= 1}
              onClick={() => updateParams({ page: currentPage - 1 })}>← Previous</button>
            <span className="muted">Page {currentPage} of {totalPages}</span>
            <button type="button" className="button secondary" disabled={currentPage >= totalPages}
              onClick={() => updateParams({ page: currentPage + 1 })}>Next →</button>
          </nav>}
        </> : <div className="empty">
          <h3>No matching drives</h3>
          <p>Try a different search or clear the filters.</p>
          <button className="button secondary" onClick={clear}>Clear filters</button>
        </div>
      }</State>
    </section>
    {overlay?.mode === 'pledge' && <Modal title={overlay.drive.title} onClose={() => setOverlay(null)}>
      <PledgeForm drive={overlay.drive} onCancel={() => setOverlay(null)} onSave={pledge => {
        refresh('Pledge reserved.');
        setOverlay({ mode: 'receipt', drive: overlay.drive, pledge });
      }} />
    </Modal>}
    {overlay?.mode === 'receipt' && <Modal title="Pledge receipt" onClose={() => setOverlay(null)}>
      <Receipt drive={overlay.drive} pledge={overlay.pledge} />
    </Modal>}
  </>;
}
