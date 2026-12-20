import { useState } from 'react';
import { CATEGORIES, DONOR_TYPES, HUBS, HUB_BY_ID, PRIORITIES, isFuture, pktDate, WINDOWS } from '../shared/constants.js';
import { useResource } from './api.js';

export const number = value => new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 }).format(value);
export const closed = drive => !isFuture(drive.deadline, WINDOWS.at(-1));
export const needs = drive => Math.max(0, drive.targetUnits - drive.pledgedUnits);

export function Message({ children, kind = 'note' }) {
  return <p className={'message ' + kind} role={kind === 'error' ? 'alert' : 'status'}>{children}</p>;
}

export function State({ resource, onRetry, children }) {
  if (resource.loading) return <Message>Loading the registry…</Message>;
  if (resource.error) return <div className="state-error">
    <Message kind="error">{resource.error.message}</Message>
    <button className="button secondary" onClick={onRetry}>Try again</button>
  </div>;
  return resource.data ? children(resource.data) : null;
}

export function Select({ options, ...props }) {
  return <select {...props}>{options.map(item => typeof item === 'string'
    ? <option key={item}>{item}</option>
    : <option key={item.value} value={item.value} disabled={item.disabled}>{item.label}</option>)}</select>;
}

export const hubOptions = [{ value: '', label: 'All collection hubs' },
  ...HUBS.map(hub => ({ value: hub.id, label: hub.name }))];

export function DriveCard({ drive, onPledge }) {
  const status = closed(drive) ? 'Closed' : needs(drive) ? drive.priority.toLowerCase() : 'Fulfilled';
  const percentage = Math.min(100, Math.round(drive.pledgedUnits / drive.targetUnits * 100));
  return <article className="drive-card">
    <div className="card-meta"><span className="reference">{drive.id}</span><span className={'pill ' + status.toLowerCase()}>{status}</span></div>
    <p className="card-category">{drive.category}</p>
    <h3>{drive.title}</h3>
    <p className="muted">{HUB_BY_ID[drive.hub].name}</p>
    <p>{drive.qualityRule}</p>
    <div className="progress-block">
      <p><strong>{number(drive.pledgedUnits)}</strong> of {number(drive.targetUnits)} {drive.unitName} pledged</p>
      <progress aria-label={'Pledge progress for ' + drive.title} max="100" value={percentage} />
      <p className="muted">Due {drive.deadline} · {number(needs(drive))} remaining</p>
    </div>
    {closed(drive) ? <p className="muted">Collections closed</p> : <button className="button secondary" onClick={() => onPledge(drive)}>Make a pledge <span aria-hidden="true">↗</span></button>}
  </article>;
}

export function SlotPicker({ hub, date, pledge, slot, onChange, revision }) {
  const query = new URLSearchParams({ date });
  if (pledge) query.set('pledge', pledge);
  const [retry, setRetry] = useState(0);
  const result = useResource(date && hub ? '/hubs/' + hub + '/windows?' + query : null, revision + retry);
  return <div className="slot-picker">
    {result.error && <div className="state-error">
      <Message kind="error">{result.error.message}</Message>
      <button type="button" className="button secondary" onClick={() => setRetry(value => value + 1)}>Retry windows</button>
    </div>}
    <label>Collection window (PKT)
      <Select name="slot" required value={slot} onChange={event => onChange(event.target.value)}
        options={[{ value: '', label: result.loading ? 'Loading windows…' : 'Choose a window' },
          ...(result.data?.windows || []).map(item => ({ value: item.slot, disabled: item.past && item.slot !== slot,
            label: item.slot + ' · ' + (item.past ? 'Passed' : item.booked >= item.capacity ? 'Full' : (item.capacity - item.booked) + ' available') }))]} />
    </label>
  </div>;
}

export function PledgeForm({ drive, pledge, mutate, onCancel, onSave, revision }) {
  const [date, setDate] = useState(pledge?.date || (drive.deadline < pktDate(1) ? drive.deadline : pktDate(1)));
  const [slot, setSlot] = useState(pledge?.slot || '');
  const [quantity, setQuantity] = useState(pledge?.quantity ?? 1);
  const [donorType, setDonorType] = useState('Individual');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const kg = Number(quantity) * drive.unitWeightKg;
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const data = { ...fields, driveId: drive.id, quantity: Number(quantity), surplus: fields.surplus === 'on', attested: fields.attested === 'on' };
    setPending(true);
    setError(null);
    try {
      const result = await mutate(pledge ? '/pledges/' + pledge.id : '/pledges', pledge ? 'PATCH' : 'POST', data);
      onSave(result.pledge);
    } catch (cause) {
      setError(cause);
    } finally {
      setPending(false);
    }
  }
  return <form className="stack form-card" onSubmit={submit}>
    <p>Collection point <strong>{HUB_BY_ID[drive.hub].name}</strong></p>
    <p className="muted">{drive.qualityRule}</p>
    <div className="form-grid">
      <label>Quantity ({drive.unitName})<input type="number" name="quantity" min="1" max="1000000" step="1" required value={quantity} onChange={event => setQuantity(event.target.value)} /></label>
      <label>Drop-off date<input type="date" name="date" min={pktDate()} max={drive.deadline} required value={date} onChange={event => { setDate(event.target.value); setSlot(''); }} /></label>
    </div>
    <SlotPicker hub={drive.hub} date={date} pledge={pledge?.id} slot={slot} onChange={setSlot} revision={revision} />
    {kg > 0 && <p className="weight-preview"><strong>{number(kg)} kg</strong>{kg >= 50 && ' · Eligible for simulated pickup'}</p>}
    <label className="check"><input type="checkbox" name="surplus" defaultChecked={pledge?.surplus} /> Allow items beyond the remaining target</label>
    {!pledge && <>
      <div className="form-grid">
        <label>Donor name<input name="name" required minLength="2" maxLength="80" /></label>
        <label>Email<input name="email" type="email" required maxLength="160" /></label>
        <label>Phone<input name="phone" type="tel" placeholder="0300-0000000" pattern="03[0-9]{2}-[0-9]{7}" required /></label>
        <label>Donor type<Select name="donorType" options={DONOR_TYPES} value={donorType} onChange={event => setDonorType(event.target.value)} /></label>
      </div>
      {donorType !== 'Individual' && <label>Organization<input name="organization" required maxLength="100" /></label>}
      <label className="check"><input type="checkbox" name="attested" required /> My items meet the quality rule.</label>
    </>}
    {error && <Message kind="error">{error.message}</Message>}
    {error?.nextSlot && <button className="button secondary" type="button" onClick={() => { setSlot(error.nextSlot); setError(null); }}>Use {error.nextSlot} PKT</button>}
    <div className="actions">
      <button className="button primary" disabled={pending}>{pending ? 'Saving…' : pledge ? 'Save changes' : 'Reserve collection'}</button>
      <button className="button secondary" type="button" onClick={onCancel} disabled={pending}>Cancel</button>
    </div>
  </form>;
}

export function DriveForm({ mutate, onSave }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    data.targetUnits = Number(data.targetUnits);
    data.unitWeightKg = Number(data.unitWeightKg);
    setPending(true);
    setError('');
    try {
      const result = await mutate('/drives', 'POST', data);
      form.reset();
      onSave('Drive ' + result.drive.id + ' was published.');
    } catch (cause) {
      setError(cause.message);
    } finally {
      setPending(false);
    }
  }
  return <form onSubmit={submit} className="stack form-card">
    <label>Drive title<input name="title" required minLength="5" maxLength="140" /></label>
    <div className="form-grid">
      <label>Category<Select name="category" options={CATEGORIES} required /></label>
      <label>Hub<Select name="hub" options={hubOptions.slice(1)} required /></label>
      <label>Target units<input name="targetUnits" type="number" min="1" max="1000000" required /></label>
      <label>Unit name<input name="unitName" required maxLength="25" placeholder="e.g. quilts" /></label>
      <label>Weight per unit (kg)<input name="unitWeightKg" type="number" min="0.01" max="10000" step="0.01" required /></label>
      <label>Priority<Select name="priority" options={PRIORITIES} required /></label>
      <label>Deadline<input name="deadline" type="date" min={pktDate()} max={pktDate(365)} required /></label>
    </div>
    <label>Quality rule<textarea name="qualityRule" rows="3" minLength="10" maxLength="350" required /></label>
    {error && <Message kind="error">{error}</Message>}
    <button className="button primary" disabled={pending}>{pending ? 'Publishing…' : 'Publish drive'}</button>
  </form>;
}
