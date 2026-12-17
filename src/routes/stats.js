import { Hono } from 'hono';
import { isMultiEntry } from '../lib/types.js';
import { isValidDateString } from '../lib/validation.js';
import {
  addDays,
  lastNDates,
  monthDates,
  monthString,
  todayString,
} from '../lib/dates.js';
import {
  ensureSeeded,
  getDailyRecord,
  getTracker,
  hasEntry,
  listDailyRecords,
  listTrackers,
  numericValue,
} from '../lib/store.js';

const stats = new Hono();

const NUMERIC_TYPES = new Set(['counter', 'number', 'rating', 'time-duration']);

function formatValue(tracker, value) {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value)) {
    if (NUMERIC_TYPES.has(tracker.type)) {
      const total = numericValue(tracker, value);
      return total === null ? null : total;
    }
    return value;
  }
  return value;
}

function summarizeTracker(tracker, records) {
  const points = [];
  for (const record of records) {
    if (!hasEntry(record, tracker.id)) continue;
    const raw = record.entries[tracker.id];
    points.push({ date: record.date, raw, value: formatValue(tracker, raw) });
  }

  const summary = {
    trackerId: tracker.id,
    name: tracker.name,
    type: tracker.type,
    unit: tracker.unit || '',
    icon: tracker.icon || '',
    category: tracker.category || 'General',
    showInDashboard: tracker.analytics?.showInDashboard !== false,
    dataPoints: points.length,
    latest: points.length > 0 ? points[points.length - 1] : null,
  };

  if (tracker.type === 'boolean') {
    const trueCount = points.filter((point) => point.raw === true).length;
    summary.trueCount = trueCount;
    summary.rate = points.length > 0 ? trueCount / points.length : 0;
  }

  if (NUMERIC_TYPES.has(tracker.type)) {
    const numbers = points
      .map((point) => numericValue(tracker, point.raw))
      .filter((number) => number !== null);
    if (numbers.length > 0) {
      summary.total = numbers.reduce((total, number) => total + number, 0);
      summary.average = summary.total / numbers.length;
      summary.min = Math.min(...numbers);
      summary.max = Math.max(...numbers);
    }
  }

  if (tracker.type === 'enum') {
    const counts = {};
    for (const point of points) {
      const items = Array.isArray(point.raw) ? point.raw : [point.raw];
      for (const item of items) {
        counts[item] = (counts[item] || 0) + 1;
      }
    }
    summary.choiceCounts = counts;
  }

  return summary;
}


function buildSparkline(tracker, recordsByDate, dates) {
  return dates.map((date) => {
    const record = recordsByDate.get(date);
    if (!record || !hasEntry(record, tracker.id)) return null;
    const raw = record.entries[tracker.id];
    if (tracker.type === 'boolean') return raw === true ? 1 : 0;
    if (NUMERIC_TYPES.has(tracker.type)) {
      const value = numericValue(tracker, raw);
      return value === null ? null : value;
    }
    return 1;
  });
}

function computeStreaks(records) {
  const activeDates = records
    .filter((record) => Object.values(record.entries || {}).some((value) => value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0) && value !== ''))
    .map((record) => record.date)
    .sort();
  const activeSet = new Set(activeDates);

  const today = todayString();
  let cursor = activeSet.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (activeSet.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  let longest = 0;
  let run = 0;
  let previous = null;
  for (const date of activeDates) {
    run = previous && addDays(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }

  return { currentStreak: current, longestStreak: longest };
}

function recordEntryCount(record) {
  if (!record?.entries) return 0;
  return Object.values(record.entries).filter((value) => {
    if (value === null || value === undefined) return false;
    if (typeof value === 'string') return value.trim() !== '';
    if (Array.isArray(value)) return value.length > 0;
    return true;
  }).length;
}

async function loadRecordsForDates(kv, dates) {
  const records = await Promise.all(dates.map((date) => getDailyRecord(kv, date)));
  return records.map((record) => ({
    date: record.date,
    entries: record.entries,
  }));
}

function buildDays(records) {
  return records.map((record) => ({
    date: record.date,
    count: recordEntryCount(record),
    entries: record.entries,
  }));
}

function parsePeriodResponse(c, records, trackers, meta) {
  return c.json({
    ...meta,
    days: buildDays(records),
    trackers: trackers.map((tracker) => summarizeTracker(tracker, records)),
  });
}

stats.get('/', async (c) => {
  const kv = c.env.DAYTICK_KV;
  await ensureSeeded(kv);
  const [trackers, records] = await Promise.all([listTrackers(kv), listDailyRecords(kv)]);
  const streaks = computeStreaks(records);
  const recentDates = lastNDates(todayString(), 14);
  const recordsByDate = new Map(records.map((record) => [record.date, record]));
  const recentDays = recentDates.map((date) => {
    const record = recordsByDate.get(date);
    return { date, count: record ? recordEntryCount(record) : 0 };
  });

  const sparkDates = lastNDates(todayString(), 7);
  const activityDates = lastNDates(todayString(), 365);
  const activityDays = activityDates.map((date) => {
    const record = recordsByDate.get(date);
    return { date, count: record ? recordEntryCount(record) : 0 };
  });

  const activeDates = records.filter((record) => recordEntryCount(record) > 0).map((record) => record.date);

  return c.json({
    trackerCount: trackers.length,
    dayCount: activeDates.length,
    entryCount: records.reduce((total, record) => total + recordEntryCount(record), 0),
    firstDate: activeDates[0] || null,
    lastDate: activeDates[activeDates.length - 1] || null,
    ...streaks,
    recentDays,
    activityDays,
    trackers: trackers.map((tracker) => ({
      ...summarizeTracker(tracker, records),
      sparkline: buildSparkline(tracker, recordsByDate, sparkDates),
    })),
  });
});

stats.get('/weekly', async (c) => {
  const kv = c.env.DAYTICK_KV;
  await ensureSeeded(kv);
  const end = c.req.query('end') || todayString();
  if (!isValidDateString(end)) {
    return c.json({ success: false, error: 'end must be in YYYY-MM-DD format' }, 400);
  }
  const dates = lastNDates(end, 7);
  const [trackers, records] = await Promise.all([listTrackers(kv), loadRecordsForDates(kv, dates)]);
  return parsePeriodResponse(c, records, trackers, { period: 'weekly', start: dates[0], end });
});

stats.get('/monthly', async (c) => {
  const kv = c.env.DAYTICK_KV;
  await ensureSeeded(kv);
  const month = c.req.query('month') || monthString();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return c.json({ success: false, error: 'month must be in YYYY-MM format' }, 400);
  }
  const dates = monthDates(month);
  const [trackers, records] = await Promise.all([listTrackers(kv), loadRecordsForDates(kv, dates)]);
  return parsePeriodResponse(c, records, trackers, {
    period: 'monthly',
    month,
    start: dates[0],
    end: dates[dates.length - 1],
  });
});

stats.get('/tracker/:trackerId', async (c) => {
  const kv = c.env.DAYTICK_KV;
  const { trackerId } = c.req.param();
  const tracker = await getTracker(kv, trackerId);
  if (!tracker) return c.json({ success: false, error: 'Tracker not found' }, 404);

  const records = await listDailyRecords(kv);
  const daysParam = Number(c.req.query('days'));
  const series = [];
  for (const record of records) {
    if (!hasEntry(record, tracker.id)) continue;
    const raw = record.entries[tracker.id];
    series.push({
      date: record.date,
      value: formatValue(tracker, raw),
      raw,
    });
  }

  const limited = Number.isFinite(daysParam) && daysParam > 0 ? series.slice(-daysParam) : series;

  return c.json({
    tracker,
    summary: summarizeTracker(tracker, records),
    series: limited,
    multiple: isMultiEntry(tracker),
  });
});

export default stats;
