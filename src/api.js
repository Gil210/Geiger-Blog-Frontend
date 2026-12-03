const DEFAULT_API_URL = 'https://blog-api-41w6.onrender.com';

const apiUrl = (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

export async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = localStorage.getItem('geigerblog-token');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  let response;
  try {
    response = await fetch(`${apiUrl}${path}`, { ...options, headers });
  } catch {
    throw new Error('Could not reach the Geigerblog API.');
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!response.ok) {
    throw new Error(data?.message || `Request failed (${response.status}).`);
  }
  return data;
}

export const api = {
  listPosts: () => request('/api/posts'),
  getPost: (id) => request(`/api/posts/${encodeURIComponent(id)}`),
  createPost: (data) => request('/api/posts', { method: 'POST', body: data }),
  updatePost: (id, data) => request(`/api/posts/${encodeURIComponent(id)}`, { method: 'PUT', body: data }),
  deletePost: (id) => request(`/api/posts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listComments: (id) => request(`/api/posts/${encodeURIComponent(id)}/comments`),
  createComment: (id, content) => request(`/api/posts/${encodeURIComponent(id)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  }),
  deleteComment: (postId, commentId) => request(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
    { method: 'DELETE' },
  ),
  register: (data) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  getMe: () => request('/api/auth/me'),
  deleteAccount: () => request('/api/auth/me', { method: 'DELETE' }),
  updateProfile: (data) => request('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(data),
  }),
  updatePassword: (data) => request('/api/auth/password', {
    method: 'PATCH',
    body: JSON.stringify(data),
  }),
};
