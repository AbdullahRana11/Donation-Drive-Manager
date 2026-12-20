import { useState } from 'react';
import { CATEGORIES, PRIORITIES, pktDate } from '../../shared/constants.js';
import { useSession } from '../context/SessionContext.jsx';
import { hubOptions, Message, Select } from './Feedback.jsx';

export function DriveForm({ onSave }) {
  const { mutate } = useSession();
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
