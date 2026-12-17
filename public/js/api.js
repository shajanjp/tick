async function request(path, { method = 'GET', body } = {}) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const response = await fetch(path, options);
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message = payload?.error || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return payload;
}

export const api = {
  getTrackers: () => request('/api/trackers'),
  createTracker: (tracker) => request('/api/trackers', { method: 'POST', body: tracker }),
  updateTracker: (id, tracker) => request(`/api/trackers/${encodeURIComponent(id)}`, { method: 'PUT', body: tracker }),
  deleteTracker: (id) => request(`/api/trackers/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getDaily: (date) => request(`/api/daily/${date}`),
  setEntry: (date, trackerId, value) =>
    request(`/api/daily/${date}/${encodeURIComponent(trackerId)}`, { method: 'PUT', body: { value } }),
  appendEntry: (date, trackerId, value) =>
    request(`/api/daily/${date}/${encodeURIComponent(trackerId)}`, { method: 'POST', body: { value } }),
  deleteEntry: (date, trackerId) =>
    request(`/api/daily/${date}/${encodeURIComponent(trackerId)}`, { method: 'DELETE' }),

  getStats: () => request('/api/stats'),
  getWeeklyStats: (end) => request(`/api/stats/weekly${end ? `?end=${end}` : ''}`),
  getMonthlyStats: (month) => request(`/api/stats/monthly${month ? `?month=${month}` : ''}`),
  getTrackerStats: (trackerId, days) =>
    request(`/api/stats/tracker/${encodeURIComponent(trackerId)}${days ? `?days=${days}` : ''}`),
};
