import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HUB_BY_ID } from '../../shared/constants.js';
import { useResource } from '../api.js';
import { closed, Modal, State } from '../components/Feedback.jsx';
import { PledgeForm } from '../components/PledgeForm.jsx';
import { Receipt } from '../components/Receipt.jsx';
import { useSession } from '../context/SessionContext.jsx';

export function PledgesPage() {
  const { revision, mutate, refresh, setPageError } = useSession();
  const [overlay, setOverlay] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const drivesResource = useResource('/drives', revision);
  const records = useResource('/pledges', revision);

  const close = () => { if (!revoking) setOverlay(null); };

  async function revoke() {
    setRevoking(true);
    try {
      await mutate('/pledges/' + overlay.pledge.id, 'DELETE');
      refresh('Pledge revoked. Its window is available again.');
      setOverlay(null);
    } catch (cause) {
      refresh('');
      setOverlay(null);
      setPageError(cause.message);
    } finally {
      setRevoking(false);
    }
  }

  return <section className="interior" aria-labelledby="pledges-title">
    <div className="section-title"><div><p className="eyebrow">Your donations</p><h1 id="pledges-title">My pledges</h1></div><Link className="button secondary" to="/drives">Browse drives</Link></div>
    <State resource={drivesResource}>{({ drives }) => {
      const byId = new Map(drives.map(drive => [drive.id, drive]));
      return <State resource={records}>{({ pledges }) =>
        pledges.length ? <div className="record-list">{pledges.map(pledge => {
          const drive = byId.get(pledge.driveId);
          if (!drive) return null;
          return <article className="record" key={pledge.id}>
            <div><span className="reference">{pledge.id}</span><h2>{drive.title}</h2>
              <p>{pledge.quantity} {drive.unitName} · {pledge.date} · {pledge.slot} PKT</p><p className="muted">{HUB_BY_ID[pledge.hub].name}</p></div>
            <div className="record-actions"><span className={'pill ' + pledge.status}>{pledge.status}</span>
              <button className="button secondary" onClick={() => setOverlay({ mode: 'receipt', drive, pledge })}>View receipt</button>
              {pledge.status === 'reserved' && <>
                {!closed(drive) && <button className="button secondary" onClick={() => setOverlay({ mode: 'pledge', drive, pledge })}>Edit</button>}
                <button className="button danger" onClick={() => setOverlay({ mode: 'revoke', drive, pledge })}>Revoke</button>
              </>}
            </div>
          </article>;
        })}</div> : <div className="empty"><h3>No pledges yet</h3><p>Choose a drive and reserve a collection window to get started.</p><Link to="/drives" className="button primary">Find a drive</Link></div>
      }</State>;
    }}</State>
    {overlay?.mode === 'pledge' && <Modal title="Edit pledge" onClose={close}>
      <PledgeForm drive={overlay.drive} pledge={overlay.pledge} onCancel={close} onSave={pledge => {
        refresh('Pledge updated.');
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
  </section>;
}
