import { HUB_BY_ID } from '../../shared/constants.js';
import { closed, needs, number } from './Feedback.jsx';

export function DriveCard({ drive, onPledge }) {
  const status = closed(drive) ? 'Closed' : needs(drive) ? drive.priority.toLowerCase() : 'Fulfilled';
  const percentage = Math.min(100, Math.round(drive.pledgedUnits / drive.targetUnits * 100));
  return <article className="drive-card">
    <div className="card-meta"><span className="reference">{drive.id}</span><span className={'pill ' + status.toLowerCase()}>{status}</span></div>
    <p className="card-category">{drive.category}</p>
    <h3>{drive.title}</h3>
    <p className="muted">{HUB_BY_ID[drive.hub].name}</p>
    <p>{drive.qualityRule}</p>
    {drive.distributionNote && <p className="impact-note"><strong>Impact update:</strong> {drive.distributionNote}</p>}
    <div className="progress-block">
      <p><strong>{number(drive.pledgedUnits)}</strong> of {number(drive.targetUnits)} {drive.unitName} pledged</p>
      <progress aria-label={'Pledge progress for ' + drive.title} max="100" value={percentage} />
      <p className="muted">Due {drive.deadline} · {number(needs(drive))} remaining</p>
    </div>
    {closed(drive) ? <p className="muted">Collections closed</p> : <button className="button secondary" onClick={() => onPledge(drive)}>Make a pledge <span aria-hidden="true">↗</span></button>}
  </article>;
}
