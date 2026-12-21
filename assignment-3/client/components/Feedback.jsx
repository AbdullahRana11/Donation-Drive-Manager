import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { HUBS, isFuture, WINDOWS } from '../../shared/constants.js';

export const number = value => new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 }).format(value);
export const closed = drive => Boolean(drive.closed) || !isFuture(drive.deadline, WINDOWS.at(-1));
export const needs = drive => Math.max(0, drive.targetUnits - drive.pledgedUnits);
export const hubOptions = [{ value: '', label: 'All collection hubs' },
  ...HUBS.map(hub => ({ value: hub.id, label: hub.name }))];

export function Brand({ to = '/drives' }) {
  return <Link to={to} className="brand" aria-label="AMANAT home">Amanat<span aria-hidden="true" /></Link>;
}

export function Message({ children, kind = 'note' }) {
  return <p className={'message ' + kind} role={kind === 'error' ? 'alert' : 'status'}>{children}</p>;
}

export function State({ resource, onRetry, children }) {
  if (resource.loading) return <Message>Loading the registry…</Message>;
  if (resource.error) return <div className="state-error">
    <Message kind="error">{resource.error.message}</Message>
    <button className="button secondary" onClick={onRetry || resource.reload}>Try again</button>
  </div>;
  return resource.data ? children(resource.data) : null;
}

export function Select({ options, ...props }) {
  return <select {...props}>{options.map(item => typeof item === 'string'
    ? <option key={item}>{item}</option>
    : <option key={item.value} value={item.value} disabled={item.disabled}>{item.label}</option>)}</select>;
}

export function Modal({ title, onClose, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return <dialog ref={dialog} aria-labelledby="modal-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="dialog-heading"><h2 id="modal-title">{title}</h2><button type="button" className="button secondary" onClick={onClose}>Close</button></div>
    {children}
  </dialog>;
}
