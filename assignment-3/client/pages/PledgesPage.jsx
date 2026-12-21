import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HUB_BY_ID, PICKUP_MIN_KG, pledgeWeightKg } from '../../shared/constants.js';
import { useResource } from '../api.js';
import { closed, Message, Modal, number, State } from '../components/Feedback.jsx';
import { PledgeForm } from '../components/PledgeForm.jsx';
import { Receipt } from '../components/Receipt.jsx';
import { useSession } from '../context/SessionContext.jsx';

export function PledgesPage() {
  const { revision, mutate, refresh, setPageError } = useSession();
  const navigate = useNavigate();
  const [overlay, setOverlay] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pickupError, setPickupError] = useState('');
  const drivesResource = useResource('/drives', revision);
  const records = useResource('/pledges', revision);
  const pickupsResource = useResource('/pickups', revision);

  const close = () => { if (!busy) { setOverlay(null); setPickupError(''); } };

  async function revoke() {
    setBusy(true);
    try {
      await mutate('/pledges/' + overlay.pledge.id, 'DELETE');
      refresh('Pledge revoked. Its window is available again.');
      setOverlay(null);
    } catch (cause) {
      refresh('');
      setOverlay(null);
      setPageError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  async function requestPickup(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setPickupError('');
    try {
      await mutate('/pickups', 'POST', {
        pledgeId: overlay.pledge.id,
        address: fields.address,
        area: fields.area,
        contactPhone: fields.contactPhone,
        notes: fields.notes || '',
      });
      refresh(`Pickup requested for ${overlay.pledge.id}.`);
      setOverlay(null);
      navigate('/pickups');
    } catch (cause) {
      setPickupError(cause.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="interior" aria-labelledby="pledges-title">
    <div className="section-title"><div><p className="eyebrow">Your donations</p><h1 id="pledges-title">My pledges</h1></div><Link className="button secondary" to="/drives">Browse drives</Link></div>
    <State resource={drivesResource}>{({ drives }) => {
      const byId = new Map(drives.map(drive => [drive.id, drive]));
      return <State resource={records}>{({ pledges }) =>
        <State resource={pickupsResource}>{({ pickups }) => {
          const pickupByPledge = new Map(pickups.map(item => [item.pledgeId, item]));
          return pledges.length ? <div className="record-list">{pledges.map(pledge => {
            const drive = byId.get(pledge.driveId);
            if (!drive) return null;
            const weightKg = pledgeWeightKg(pledge.quantity, drive.unitWeightKg);
            const pickup = pickupByPledge.get(pledge.id);
            const pickupLocked = Boolean(pickup && pickup.status !== 'requested');
            return <article className="record" key={pledge.id}>
              <div><span className="reference">{pledge.id}</span><h2>{drive.title}</h2>
                <p>{pledge.quantity} {drive.unitName} ({number(weightKg)} kg) · {pledge.date} · {pledge.slot} PKT</p>
                <p className="muted">{HUB_BY_ID[pledge.hub].name}</p></div>
              <div className="record-actions"><span className={'pill ' + pledge.status}>{pledge.status}</span>
                <button className="button secondary" onClick={() => setOverlay({ mode: 'receipt', drive, pledge })}>View receipt</button>
                {pickup && <Link className="button secondary" to="/pickups">Pickup: {pickup.status}</Link>}
                {pledge.status === 'reserved' && <>
                  {!pickup && weightKg >= PICKUP_MIN_KG && (
                    <button className="button primary" onClick={() => { setPickupError(''); setOverlay({ mode: 'pickup', drive, pledge, weightKg }); }}>
                      Request pickup
                    </button>
                  )}
                  {!closed(drive) && !pickupLocked && <button className="button secondary" onClick={() => setOverlay({ mode: 'pledge', drive, pledge })}>Edit</button>}
                  {!pickupLocked && <button className="button danger" onClick={() => setOverlay({ mode: 'revoke', drive, pledge })}>Revoke</button>}
                </>}
              </div>
            </article>;
          })}</div> : <div className="empty"><h3>No pledges yet</h3><p>Choose a drive and reserve a collection window to get started.</p><Link to="/drives" className="button primary">Find a drive</Link></div>;
        }}</State>
      }</State>;
    }}</State>
    {overlay?.mode === 'pledge' && <Modal title="Edit pledge" onClose={close}>
      <PledgeForm drive={overlay.drive} pledge={overlay.pledge} onCancel={close} onSave={pledge => {
        refresh('Pledge updated.');
        setOverlay({ mode: 'receipt', drive: overlay.drive, pledge });
      }} />
    </Modal>}
    {overlay?.mode === 'receipt' && <Modal title="Pledge receipt" onClose={close}><Receipt drive={overlay.drive} pledge={overlay.pledge} /></Modal>}
    {overlay?.mode === 'pickup' && <Modal title="Request bulk pickup" onClose={close}>
      <form className="form-card stack" onSubmit={requestPickup}>
        <p><strong>{overlay.pledge.id}</strong> · {number(overlay.weightKg)} kg for {overlay.drive.title}</p>
        <label>Pickup address<input name="address" required minLength="5" maxLength="200" placeholder="House 14, Street 6, Sector G-10/2" /></label>
        <div className="form-grid">
          <label>Area / Sector<input name="area" required minLength="2" maxLength="100" placeholder="Islamabad G-10" /></label>
          <label>Contact phone<input name="contactPhone" type="tel" required pattern="03[0-9]{2}-[0-9]{7}"
            defaultValue={overlay.pledge.phone || ''} placeholder="0300-0000000" /></label>
        </div>
        <label>Access notes (optional)<textarea name="notes" rows="2" maxLength="300" placeholder="Gate code or loading instructions" /></label>
        {pickupError && <Message kind="error">{pickupError}</Message>}
        <div className="actions">
          <button className="button primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit pickup request'}</button>
          <button type="button" className="button secondary" onClick={close} disabled={busy}>Cancel</button>
        </div>
      </form>
    </Modal>}
    {overlay?.mode === 'revoke' && <Modal title="Revoke pledge?" onClose={close}>
      <div className="form-card stack"><p>Revoking {overlay.pledge.id} releases the reserved collection window.</p>
        <div className="actions"><button className="button danger" onClick={revoke} disabled={busy}>{busy ? 'Revoking…' : 'Revoke pledge'}</button>
          <button className="button secondary" onClick={close} disabled={busy}>Cancel</button></div>
      </div>
    </Modal>}
  </section>;
}
