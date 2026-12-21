import { useState } from 'react';
import { DONOR_TYPES, HUB_BY_ID, PICKUP_MIN_KG, pktDate, pledgeWeightKg } from '../../shared/constants.js';
import { useResource } from '../api.js';
import { useSession } from '../context/SessionContext.jsx';
import { Message, number, Select } from './Feedback.jsx';

function SlotPicker({ hub, date, pledge, slot, onChange, revision }) {
  const query = new URLSearchParams({ date });
  if (pledge) query.set('pledge', pledge);
  const result = useResource(date && hub ? '/hubs/' + hub + '/windows?' + query : null, revision);
  return <div className="slot-picker">
    {result.error && <div className="state-error">
      <Message kind="error">{result.error.message}</Message>
      <button type="button" className="button secondary" onClick={result.reload}>Retry windows</button>
    </div>}
    <label>Collection window (PKT)
      <Select name="slot" required value={slot} onChange={event => onChange(event.target.value)}
        options={[{ value: '', label: result.loading ? 'Loading windows…' : 'Choose a window' },
          ...(result.data?.windows || []).map(item => ({ value: item.slot, disabled: item.past && item.slot !== slot,
            label: item.slot + ' · ' + (item.past ? 'Passed' : item.booked >= item.capacity ? 'Full' : (item.capacity - item.booked) + ' available') }))]} />
    </label>
  </div>;
}

export function PledgeForm({ drive, pledge, onCancel, onSave }) {
  const { mutate, revision } = useSession();
  const [date, setDate] = useState(pledge?.date || (drive.deadline < pktDate(1) ? drive.deadline : pktDate(1)));
  const [slot, setSlot] = useState(pledge?.slot || '');
  const [quantity, setQuantity] = useState(pledge?.quantity ?? 1);
  const [donorType, setDonorType] = useState('Individual');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const kg = pledgeWeightKg(quantity, drive.unitWeightKg);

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
    {kg > 0 && <p className="weight-preview"><strong>{number(kg)} kg</strong>{kg >= PICKUP_MIN_KG && ' · Eligible for bulk pickup'}</p>}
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
