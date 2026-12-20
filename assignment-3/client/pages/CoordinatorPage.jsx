import { useState } from 'react';
import { HUB_BY_ID } from '../../shared/constants.js';
import { useResource } from '../api.js';
import { DriveForm } from '../components/DriveForm.jsx';
import { hubOptions, Message, Select, State } from '../components/Feedback.jsx';
import { useSession } from '../context/SessionContext.jsx';

export function CoordinatorPage() {
  const { revision, mutate, refresh } = useSession();
  const [hub, setHub] = useState('');
  const [status, setStatus] = useState('reserved');
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const drivesResource = useResource('/drives', revision);
  const queue = useResource('/check-ins' + (hub ? '?hub=' + hub : ''), revision);

  async function receive(pledge) {
    setPending(pledge.id);
    setError('');
    try {
      await mutate('/check-ins/' + pledge.id, 'PATCH', { status: 'received' });
      refresh(pledge.id + ' was checked in. The donor can now see it as received.');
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
    <State resource={drivesResource}>{({ drives }) => {
      const byId = new Map(drives.map(drive => [drive.id, drive]));
      return <State resource={queue}>{({ queue: entries }) => {
        const visible = entries.filter(item => item.status === status);
        return visible.length ? <div className="record-list">{visible.map(pledge => <article className="record" key={pledge.id}>
          <div><span className="reference">{pledge.id}</span>
            <h2>{byId.get(pledge.driveId)?.title}</h2>
            <p>{pledge.name} · {pledge.quantity} {byId.get(pledge.driveId)?.unitName} · {HUB_BY_ID[pledge.hub].name}</p>
            <p className="muted">{pledge.date} · {pledge.slot} PKT</p></div>
          <div className="record-actions">{pledge.status === 'received' ? <span className="pill received">Received</span>
            : <button className="button primary" disabled={Boolean(pending)} onClick={() => receive(pledge)}>{pending === pledge.id ? 'Checking in…' : 'Mark as received'}</button>}</div>
        </article>)}</div> : <div className="empty"><h3>No {status === 'received' ? 'received pledges' : 'pledges awaiting check-in'}</h3><p>New bookings show up here once a donor reserves a slot.</p></div>;
      }}</State>;
    }}</State>
    <details className="register"><summary>Register a new drive</summary><DriveForm onSave={refresh} /></details>
  </section>;
}
