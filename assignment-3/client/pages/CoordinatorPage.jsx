import { useState } from 'react';
import { HUB_BY_ID, pktDate, PRIORITIES } from '../../shared/constants.js';
import { useResource } from '../api.js';
import { DriveForm } from '../components/DriveForm.jsx';
import { hubOptions, Message, Select, State } from '../components/Feedback.jsx';
import { useSession } from '../context/SessionContext.jsx';

function DriveEditPanel({ drives, onSave }) {
  const { mutate } = useSession();
  const [selectedId, setSelectedId] = useState(drives[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const drive = drives.find(item => item.id === selectedId) || drives[0];

  if (!drive) return null;

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const data = {
      title: fields.title,
      priority: fields.priority,
      targetUnits: Number(fields.targetUnits),
      qualityRule: fields.qualityRule,
      closed: fields.closed === 'on',
      distributionNote: fields.distributionNote || '',
    };
    if (fields.deadline !== drive.deadline) data.deadline = fields.deadline;
    setBusy(true);
    setError('');
    try {
      await mutate('/drives/' + drive.id, 'PATCH', data);
      onSave(`Drive ${drive.id} was updated.`);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  const formKey = [
    drive.id, drive.title, drive.priority, drive.targetUnits, drive.deadline,
    drive.qualityRule, drive.closed ? '1' : '0', drive.distributionNote || '',
  ].join('|');

  return <form key={formKey} className="stack form-card" onSubmit={submit}>
    <label>Select drive
      <Select value={drive.id} onChange={event => { setSelectedId(event.target.value); setError(''); }}
        options={drives.map(item => ({ value: item.id, label: `${item.id} — ${item.title}` }))} />
    </label>
    <label>Drive title<input name="title" required minLength="5" maxLength="140" defaultValue={drive.title} /></label>
    <div className="form-grid">
      <label>Priority<Select name="priority" options={PRIORITIES} defaultValue={drive.priority} required /></label>
      <label>Target units (min received: {drive.receivedUnits})
        <input name="targetUnits" type="number" min={Math.max(1, drive.receivedUnits)} max="1000000" required defaultValue={drive.targetUnits} />
      </label>
      <label>Deadline<input name="deadline" type="date" min={drive.deadline < pktDate() ? drive.deadline : pktDate()} max={pktDate(365)} required defaultValue={drive.deadline} /></label>
    </div>
    <label>Quality rule<textarea name="qualityRule" rows="2" minLength="10" maxLength="350" required defaultValue={drive.qualityRule} /></label>
    <label>Distribution impact note (optional)
      <textarea name="distributionNote" rows="2" maxLength="300" defaultValue={drive.distributionNote || ''}
        placeholder="e.g. 120 quilts delivered to Sector H-12 shelter" />
    </label>
    <label className="check"><input type="checkbox" name="closed" defaultChecked={Boolean(drive.closed)} /> Close this drive to new pledges</label>
    {error && <Message kind="error">{error}</Message>}
    <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save drive changes'}</button>
  </form>;
}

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
      return <>
        <State resource={queue}>{({ queue: entries }) => {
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
        <details className="register"><summary>Edit or close a drive</summary><DriveEditPanel drives={drives} onSave={refresh} /></details>
      </>;
    }}</State>
    <details className="register"><summary>Register a new drive</summary><DriveForm onSave={refresh} /></details>
  </section>;
}
