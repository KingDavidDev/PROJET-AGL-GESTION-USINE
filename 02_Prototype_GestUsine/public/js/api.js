// Accès à l'API REST du serveur GestUsine

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details || {};
  }
}

async function request(method, url, body) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* réponse vide */
  }
  if (!res.ok) {
    if (res.status === 401 && !url.endsWith('/login')) {
      window.dispatchEvent(new CustomEvent('session-expiree'));
    }
    throw new ApiError(res.status, data?.error || `Erreur ${res.status}`, data?.details);
  }
  return data;
}

const optionsCache = new Map();

export const api = {
  get: (url) => request('GET', url),
  post: (url, body) => request('POST', url, body),
  put: (url, body) => request('PUT', url, body),
  del: (url) => request('DELETE', url),

  login: (login, mot_de_passe) => request('POST', '/api/auth/login', { login, mot_de_passe }),
  logout: () => request('POST', '/api/auth/logout'),
  me: () => request('GET', '/api/auth/me'),
  meta: () => request('GET', '/api/meta'),

  list: (res, params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null));
    return request('GET', `/api/${res}?${qs}`);
  },
  one: (res, id) => request('GET', `/api/${res}/${encodeURIComponent(id)}`),
  create: (res, data) => { optionsCache.delete(res); return request('POST', `/api/${res}`, data); },
  update: (res, id, data) => { optionsCache.delete(res); return request('PUT', `/api/${res}/${encodeURIComponent(id)}`, data); },
  remove: (res, id) => { optionsCache.delete(res); return request('DELETE', `/api/${res}/${encodeURIComponent(id)}`); },

  async options(res) {
    if (!optionsCache.has(res)) optionsCache.set(res, request('GET', `/api/${res}?options=1`));
    try {
      return await optionsCache.get(res);
    } catch (e) {
      optionsCache.delete(res);
      throw e;
    }
  },
  clearCache: () => optionsCache.clear(),
};
