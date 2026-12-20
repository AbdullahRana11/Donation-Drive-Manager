import { HUB_BY_ID } from '../../shared/constants.js';
import { number } from './Feedback.jsx';

export function Receipt({ drive, pledge }) {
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
