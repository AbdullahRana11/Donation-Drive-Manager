import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CATEGORIES, HUB_BY_ID, HUBS } from '../../shared/constants.js';
import { useResource } from '../api.js';
import { DriveCard } from '../components/DriveCard.jsx';
import { closed, hubOptions, Modal, needs, number, Select, State } from '../components/Feedback.jsx';
import { PledgeForm } from '../components/PledgeForm.jsx';
import { Receipt } from '../components/Receipt.jsx';
import { useSession } from '../context/SessionContext.jsx';

export function DrivesPage() {
  const { user, revision, refresh } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [hub, setHub] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [overlay, setOverlay] = useState(null);
  const data = useResource('/drives', revision);

  useEffect(() => {
    if (!user || !location.state?.pledgeDriveId || !data.data?.drives) return;
    const match = data.data.drives.find(drive => drive.id === location.state.pledgeDriveId);
    if (match && !closed(match)) setOverlay({ mode: 'pledge', drive: match });
    navigate('/drives', { replace: true, state: null });
  }, [user, location.state, data.data, navigate]);

  function startPledge(drive) {
    if (!user) return navigate('/login', { state: { from: '/drives', pledgeDriveId: drive.id } });
    setOverlay({ mode: 'pledge', drive });
  }

  function clear() {
    setSearch('');
    setCategory('');
    setHub('');
    setOnlyOpen(false);
  }

  return <State resource={data}>{({ drives }) => {
    const visible = drives.filter(drive =>
      (!onlyOpen || !closed(drive)) && (!category || drive.category === category) && (!hub || drive.hub === hub)
      && [drive.id, drive.title, drive.qualityRule, HUB_BY_ID[drive.hub].name].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
    const active = drives.filter(drive => !closed(drive) && needs(drive)).length;
    const pledged = drives.reduce((total, drive) => total + drive.pledgedUnits, 0);
    const received = drives.reduce((total, drive) => total + drive.receivedUnits, 0);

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
        {visible.length ? <div className="card-grid">{visible.map(drive => <DriveCard key={drive.id} drive={drive} onPledge={startPledge} />)}</div>
          : <div className="empty"><h3>No matching drives</h3><p>Try a different search or clear the filters.</p><button className="button secondary" onClick={clear}>Clear filters</button></div>}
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
  }}</State>;
}
