const API = import.meta.env.VITE_API_URL || '';

async function request(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Algo deu errado. Tente de novo.');
  return data;
}

export const api = {
  register: (name, email, password) => request('/api/auth/register', { method: 'POST', body: { name, email, password } }),
  login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password } }),
  demo: () => request('/api/auth/demo', { method: 'POST' }),
  listTasks: (token, { status, search } = {}) => {
    const q = new URLSearchParams();
    if (status && status !== 'todas') q.set('status', status);
    if (search) q.set('search', search);
    return request(`/api/tasks${q.toString() ? `?${q}` : ''}`, { token });
  },
  createTask: (token, task) => request('/api/tasks', { method: 'POST', body: task, token }),
  updateTask: (token, id, changes) => request(`/api/tasks/${id}`, { method: 'PUT', body: changes, token }),
  deleteTask: (token, id) => request(`/api/tasks/${id}`, { method: 'DELETE', token }),
};
