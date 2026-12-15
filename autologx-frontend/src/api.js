const configuredBase = import.meta.env.VITE_API_BASE_URL || '';
export const apiBase = configuredBase.trim().replace(/\/+$/, '');

export async function apiRequest(path, token, { body, signal, method = body ? 'POST' : 'GET' } = {}) {
  if (!apiBase) throw new Error('The app needs its backend URL configured before connecting.');
  let response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      method, signal,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Cannot reach the backend. Check your connection and the allowed frontend address.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(response.status === 401 ? 'Your session has expired. Please sign in again.'
      : response.status === 404 ? 'This feature is unavailable. Check that the updated backend is deployed.'
      : payload?.message || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  if (!payload || payload.success === false) throw new Error(payload?.message || 'The backend returned an invalid response.');
  return payload?.data;
}
