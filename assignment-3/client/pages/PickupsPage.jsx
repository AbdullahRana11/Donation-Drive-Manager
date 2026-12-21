import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HUB_BY_ID, PICKUP_MIN_KG } from '../../shared/constants.js';
import { useResource } from '../api.js';
import { hubOptions, Message, Modal, number, Select, State } from '../components/Feedback.jsx';
import { useSession } from '../context/SessionContext.jsx';

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'collected', label: 'Collected' },
];

export function PickupsPage() {
  const { user, revision, mutate, refresh } = useSession();
  const isCoordinator = user?.role === 'coordinator';
  const [statusFilter, setStatusFilter] = useState('');
  const [hubFilter, setHubFilter] = useState('');
  const [dispatching, setDispatching] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const query = new URLSearchParams();
  if (statusFilter) query.set('status', statusFilter);
  if (isCoordinator && hubFilter) query.set('hub', hubFilter);
  const queryString = query.toString();

  const drivesResource = useResource('/drives', revision);
  const pickupsResource = useResource('/pickups' + (queryString ? '?' + queryString : ''), revision);

  async function submitDispatch(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const nextStatus = dispatching.status === 'requested' ? 'scheduled' : 'collected';
    setBusy(true);
    setError('');
    try {
      await mutate('/pickups/' + dispatching.id, 'PATCH', {
        status: nextStatus,
        volunteerName: fields.volunteerName || '',
        dispatchNote: fields.dispatchNote || '',
      });
      refresh(`Pickup ${dispatching.id} marked as ${nextStatus}.`);
      setDispatching(null);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="interior" aria-labelledby="pickups-title">
    <div className="section-title">
      <div>
        <p className="eyebrow">{isCoordinator ? 'Volunteer dispatch' : `Bulk pickups (${PICKUP_MIN_KG} kg+)`}</p>
        <h1 id="pickups-title">Pickup requests</h1>
      </div>
      <Link className="button secondary" to="/pledges">My pledges</Link>
    </div>
    <p>{isCoordinator
      ? 'Review bulk pickup requests and transition them from requested to scheduled to collected.'
      : `Track bulk pickup requests for your reserved pledges weighing ${PICKUP_MIN_KG} kg or more.`}</p>

    <div className="filters compact">
      <label>Status<Select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} options={STATUS_OPTIONS} /></label>
      {isCoordinator && (
        <label>Collection hub<Select value={hubFilter} onChange={event => setHubFilter(event.target.value)} options={hubOptions} /></label>
      )}
    </div>

    <State resource={drivesResource}>{({ drives }) => {
      const byId = new Map(drives.map(drive => [drive.id, drive]));
      return <State resource={pickupsResource}>{({ pickups }) =>
        pickups.length ? <div className="record-list">{pickups.map(pickup => {
          const drive = byId.get(pickup.driveId);
          return <article className="record" key={pickup.id}>
            <div>
              <span className="reference">{pickup.id} · {pickup.pledgeId}</span>
              <h2>{drive?.title || pickup.driveId}</h2>
              <p>{number(pickup.weightKg)} kg · {pickup.area} · {HUB_BY_ID[pickup.hub]?.name}</p>
              <p className="muted">{pickup.address} · Contact {pickup.contactPhone}</p>
              {pickup.notes && <p className="muted">Donor note: {pickup.notes}</p>}
              {(pickup.volunteerName || pickup.dispatchNote) && (
                <p className="muted">
                  {pickup.volunteerName && <>Volunteer: <strong>{pickup.volunteerName}</strong></>}
                  {pickup.volunteerName && pickup.dispatchNote && ' · '}
                  {pickup.dispatchNote}
                </p>
              )}
            </div>
            <div className="record-actions">
              <span className={'pill ' + pickup.status}>{pickup.status}</span>
              {isCoordinator && pickup.status !== 'collected' && (
                <button className="button primary" onClick={() => { setError(''); setDispatching(pickup); }}>
                  {pickup.status === 'requested' ? 'Schedule pickup' : 'Mark collected'}
                </button>
              )}
            </div>
          </article>;
        })}</div> : <div className="empty">
          <h3>No pickup requests found</h3>
          <p>{isCoordinator
            ? 'No bulk pickup requests match the current filter.'
            : `Reserved pledges weighing ${PICKUP_MIN_KG} kg or more can request a pickup from My pledges.`}</p>
          <Link to="/pledges" className="button primary">Go to My pledges</Link>
        </div>
      }</State>;
    }}</State>

    {dispatching && <Modal title={dispatching.status === 'requested' ? 'Schedule pickup' : 'Mark pickup collected'}
      onClose={() => { if (!busy) setDispatching(null); }}>
      <form className="form-card stack" onSubmit={submitDispatch}>
        <p><strong>{dispatching.id}</strong> ({number(dispatching.weightKg)} kg) · {dispatching.address}, {dispatching.area}</p>
        <label>Volunteer name
          <input name="volunteerName" maxLength="80" defaultValue={dispatching.volunteerName || ''}
            placeholder="e.g. Usman Tariq" />
        </label>
        <label>Dispatch note
          <textarea name="dispatchNote" rows="3" maxLength="300" defaultValue={dispatching.dispatchNote || ''}
            placeholder="Arrival window or vehicle details" />
        </label>
        {error && <Message kind="error">{error}</Message>}
        <div className="actions">
          <button className="button primary" disabled={busy}>
            {busy ? 'Saving…' : dispatching.status === 'requested' ? 'Confirm schedule' : 'Confirm collected'}
          </button>
          <button type="button" className="button secondary" disabled={busy} onClick={() => setDispatching(null)}>Cancel</button>
        </div>
      </form>
    </Modal>}
  </section>;
}
