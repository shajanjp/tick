import { DEFAULT_TRACKERS, SEED_FLAG_KEY } from './defaults.js';
import { isMultiEntry } from './types.js';

const TRACKER_PREFIX = 'trackers:';
const DAILY_PREFIX = 'daily:';

const trackerKey = (id) => `${TRACKER_PREFIX}${id}`;
const dailyKey = (date) => `${DAILY_PREFIX}${date}`;

async function listAllKeys(kv, prefix) {
  const keys = [];
  let cursor;
  do {
    const result = await kv.list({ prefix, cursor });
    keys.push(...result.keys.map((key) => key.name));
    cursor = result.list_complete ? undefined : result.cursor;
  } while (cursor);
  return keys;
}

export function sortTrackers(trackers) {
  return [...trackers].sort((a, b) => {
    const orderDiff = (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0);
    if (orderDiff !== 0) return orderDiff;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

export async function ensureSeeded(kv) {
  const flag = await kv.get(SEED_FLAG_KEY);
  if (flag) return;
  const existing = await kv.list({ prefix: TRACKER_PREFIX, limit: 1 });
  if (existing.keys.length === 0) {
    await Promise.all(DEFAULT_TRACKERS.map((tracker) => kv.put(trackerKey(tracker.id), JSON.stringify(tracker))));
  }
  await kv.put(SEED_FLAG_KEY, '1');
}

export async function listTrackers(kv) {
  const keys = await listAllKeys(kv, TRACKER_PREFIX);
  if (keys.length === 0) return [];
  const records = await Promise.all(keys.map((key) => kv.get(key, 'json')));
  return sortTrackers(records.filter(Boolean));
}

export async function getTracker(kv, id) {
  return kv.get(trackerKey(id), 'json');
}

export async function saveTracker(kv, tracker) {
  await kv.put(trackerKey(tracker.id), JSON.stringify(tracker));
  return tracker;
}

export async function removeTracker(kv, id) {
  await kv.delete(trackerKey(id));
}

export async function getDailyRecord(kv, date) {
  const record = await kv.get(dailyKey(date), 'json');
  return {
    date,
    entries: record && record.entries ? record.entries : {},
  };
}

export async function saveDailyRecord(kv, record) {
  const hasEntries = record.entries && Object.keys(record.entries).length > 0;
  if (!hasEntries) {
    await kv.delete(dailyKey(record.date));
    return record;
  }
  await kv.put(dailyKey(record.date), JSON.stringify(record));
  return record;
}

export async function listDailyRecords(kv) {
  const keys = await listAllKeys(kv, DAILY_PREFIX);
  if (keys.length === 0) return [];
  const records = await Promise.all(keys.map((key) => kv.get(key, 'json')));
  return records
    .filter((record) => record && record.date)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function hasEntry(record, trackerId) {
  const value = record?.entries?.[trackerId];
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/**
 * Extract numeric values from a tracker entry. Used for statistics.
 * Multi-entry trackers are summed unless `sum: false` is passed.
 */
export function numericValue(tracker, rawValue, { sum = true } = {}) {
  if (rawValue === undefined || rawValue === null) return null;

  if (Array.isArray(rawValue)) {
    const numbers = rawValue
      .map((item) => (typeof item === 'object' && item !== null ? Number(item.value) : Number(item)))
      .filter((number) => Number.isFinite(number));
    if (numbers.length === 0) return null;
    if (sum) return numbers.reduce((total, number) => total + number, 0);
    return numbers[numbers.length - 1];
  }

  if (typeof rawValue === 'boolean') return rawValue ? 1 : 0;

  const number = Number(rawValue);
  return Number.isFinite(number) ? number : null;
}

export function isMultipleTracker(tracker) {
  return isMultiEntry(tracker);
}
