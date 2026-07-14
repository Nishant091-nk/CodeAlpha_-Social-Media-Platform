// Minimal API client — wraps fetch, attaches the JWT, and normalizes errors.
const Api = (() => {
  const BASE = '/api';

  function token() {
    return localStorage.getItem('threadline_token');
  }

  async function request(path, { method = 'GET', body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const t = token();
    if (t) headers.Authorization = `Bearer ${t}`;

    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (res.status === 204) return null;

    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      // No JSON body (e.g. some error responses) — leave data as null.
    }

    if (!res.ok) {
      const message = (data && data.error) || `Request failed (${res.status})`;
      throw new Error(message);
    }
    return data;
  }

  return {
    // auth
    register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
    login: (payload) => request('/auth/login', { method: 'POST', body: payload }),

    // users
    getUser: (username) => request(`/users/${encodeURIComponent(username)}`),
    updateMe: (payload) => request('/users/me', { method: 'PUT', body: payload }),
    follow: (userId) => request(`/users/${userId}/follow`, { method: 'POST' }),
    unfollow: (userId) => request(`/users/${userId}/follow`, { method: 'DELETE' }),

    // posts
    getFeed: ({ scope = 'global', user, page = 1 } = {}) => {
      const params = new URLSearchParams({ scope, page: String(page) });
      if (user) params.set('user', user);
      return request(`/posts?${params.toString()}`);
    },
    createPost: (content) => request('/posts', { method: 'POST', body: { content } }),
    deletePost: (postId) => request(`/posts/${postId}`, { method: 'DELETE' }),
    like: (postId) => request(`/posts/${postId}/like`, { method: 'POST' }),
    unlike: (postId) => request(`/posts/${postId}/like`, { method: 'DELETE' }),

    // comments
    getComments: (postId) => request(`/posts/${postId}/comments`),
    addComment: (postId, content) =>
      request(`/posts/${postId}/comments`, { method: 'POST', body: { content } }),
    deleteComment: (postId, commentId) =>
      request(`/posts/${postId}/comments/${commentId}`, { method: 'DELETE' }),
  };
})();
