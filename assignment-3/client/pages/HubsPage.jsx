import { useState } from 'react';
import { HUB_BY_ID, HUBS, pktDate } from '../../shared/constants.js';
import { useResource } from '../api.js';
import { State } from '../components/Feedback.jsx';
import { useSession } from '../context/SessionContext.jsx';

export function HubsPage() {
  const { revision } = useSession();
  const [hub, setHub] = useState(HUBS[0].id);
  const [date, setDate] = useState(pktDate(1));
  const result = useResource(date ? '/hubs/' + hub + '/windows?date=' + date : null, revision);

  return <section className="interior" aria-labelledby="hubs-title">
    <div className="section-title"><div><p className="eyebrow">Islamabad &amp; Rawalpindi</p><h1 id="hubs-title">Collection hubs</h1></div></div>
    <div className="hub-grid" role="group" aria-label="Choose a collection hub">{HUBS.map(item =>
      <button className="hub-card" key={item.id} aria-pressed={hub === item.id} onClick={() => setHub(item.id)}>
        <span className="eyebrow">{item.area}</span><strong>{item.name}</strong><span>{item.coordinator}</span>
      </button>)}</div>
    <div className="stack form-card"><h2>{HUB_BY_ID[hub].name}</h2>
      <label>Collection date<input type="date" min={pktDate()} max={pktDate(365)} value={date} onChange={event => setDate(event.target.value)} /></label>
      {date && <State resource={result}>{({ windows }) =>
        <ul className="windows">{windows.map(window => <li key={window.slot}><span>{window.slot} PKT</span><strong>{window.past ? 'Passed' : window.booked + ' / ' + window.capacity + ' booked'}</strong></li>)}</ul>
      }</State>}
    </div>
  </section>;
}
