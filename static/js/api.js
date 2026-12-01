const GUEST_KEY = 'sakina_guest_id';
const TOKEN_KEY = 'sakina_token';

export function getGuestId() {
  let gid = localStorage.getItem(GUEST_KEY);
  if (!gid) {
    gid = 'g_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    localStorage.setItem(GUEST_KEY, gid);
  }
  return gid;
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  headers['X-Guest-Id'] = getGuestId();

  const res = await fetch(url, { ...options, headers });
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    const msg = (payload && (payload.detail || payload.message)) || `خطأ في الاتصال (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return payload;
}
