import { useEffect, useState } from 'react';

export async function request(path, { method = 'GET', data, csrf, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  if (csrf) headers['X-CSRF-Token'] = csrf;
  const response = await fetch('/api' + path, {
    method, headers, signal, credentials: 'same-origin',
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('amanat-expired'));
  if (response.status === 204) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || 'The request could not be completed.'), {
    status: response.status, nextSlot: result.nextSlot,
  });
  return result;
}

export function useResource(path, revision = 0) {
  const [resource, setResource] = useState({ path: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setResource(previous => previous.path === path && previous.data ? previous : { path, loading: true });
    request(path, { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setResource({ path, data });
      })
      .catch(error => {
        if (!controller.signal.aborted) setResource({ path, error });
      });
    return () => controller.abort();
  }, [path, revision, tick]);
  const current = resource.path === path ? resource : { loading: Boolean(path) };
  return { ...current, reload: () => setTick(value => value + 1) };
}
