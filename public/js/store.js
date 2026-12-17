import { api } from './api.js';

const { reactive } = Vue;

export const store = reactive({
  trackers: [],
  trackersLoaded: false,
  toast: null,
});

let toastTimer = null;

export function notify(message, type = 'info') {
  store.toast = { message, type };
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    store.toast = null;
  }, 2600);
}

export async function loadTrackers() {
  try {
    store.trackers = await api.getTrackers();
    store.trackersLoaded = true;
  } catch (error) {
    store.trackersLoaded = true;
    notify(error.message, 'error');
  }
  return store.trackers;
}
