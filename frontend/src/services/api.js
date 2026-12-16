const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let authToken = localStorage.getItem('civiccare_token') || '';

export function setAuthToken(token) {
  authToken = token || '';
  if (token) {
    localStorage.setItem('civiccare_token', token);
  } else {
    localStorage.removeItem('civiccare_token');
  }
}

export function getAuthToken() {
  return authToken;
}

export function resolveMediaUrl(pathOrUrl) {
  if (!pathOrUrl) return '';
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://') || pathOrUrl.startsWith('data:')) {
    return pathOrUrl;
  }
  const baseOrigin = API_BASE.startsWith('http') ? new URL(API_BASE).origin : '';
  return `${baseOrigin}${pathOrUrl}`;
}

async function requestWithRetry(url, options = {}, retries = 1) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 15000);

  try {
    const headers = new Headers(options.headers || {});
    if (authToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }
    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
      const firstFieldErr =
        typeof data === 'object' && Array.isArray(data?.errors) && data.errors[0]
          ? `${data.errors[0].path ? data.errors[0].path + ': ' : ''}${data.errors[0].message}`
          : '';
      const msg = firstFieldErr || (typeof data === 'object' && data?.message) || `Request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      if (res.status >= 500 && retries > 0) {
        await new Promise((r) => setTimeout(r, 600));
        return requestWithRetry(url, options, retries - 1);
      }
      throw err;
    }

    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection.');
    }
    if (!err.status && retries > 0 && navigator.onLine) {
      await new Promise((r) => setTimeout(r, 600));
      return requestWithRetry(url, options, retries - 1);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export const api = {
  get: (path) => requestWithRetry(`${API_BASE}${path}`, { method: 'GET' }),
  post: (path, body) =>
    requestWithRetry(`${API_BASE}${path}`, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  patch: (path, body) =>
    requestWithRetry(`${API_BASE}${path}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  put: (path, body) =>
    requestWithRetry(`${API_BASE}${path}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  delete: (path) => requestWithRetry(`${API_BASE}${path}`, { method: 'DELETE' }),
  downloadUrl: (path) => `${API_BASE}${path}`,
};

