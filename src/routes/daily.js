import { Hono } from 'hono';
import { isMultiEntry } from '../lib/types.js';
import { isValidDateString, isEmptyValue, validateValue } from '../lib/validation.js';
import { getDailyRecord, getTracker, saveDailyRecord } from '../lib/store.js';

const daily = new Hono();

function validateDateParam(c, date) {
  if (!isValidDateString(date)) {
    return c.json({ success: false, error: 'Date must be in YYYY-MM-DD format' }, 400);
  }
  return null;
}

async function parseValueBody(c) {
  try {
    const body = await c.req.json();
    if (!body || typeof body !== 'object' || !('value' in body)) {
      return { error: 'Request body must include a "value" field' };
    }
    return { value: body.value };
  } catch {
    return { error: 'Invalid JSON body' };
  }
}

function enforceMaxEntries(tracker, entries) {
  const max = Number(tracker.maxEntriesPerDay);
  if (Number.isFinite(max) && max > 0 && entries.length > max) {
    return `Tracker allows at most ${max} entries per day`;
  }
  return null;
}

daily.get('/:date', async (c) => {
  const kv = c.env.DAYTICK_KV;
  const { date } = c.req.param();
  const invalid = validateDateParam(c, date);
  if (invalid) return invalid;

  const record = await getDailyRecord(kv, date);
  return c.json(record);
});

daily.put('/:date/:trackerId', async (c) => {
  const kv = c.env.DAYTICK_KV;
  const { date, trackerId } = c.req.param();
  const invalid = validateDateParam(c, date);
  if (invalid) return invalid;

  const tracker = await getTracker(kv, trackerId);
  if (!tracker) return c.json({ success: false, error: 'Tracker not found' }, 404);

  const parsed = await parseValueBody(c);
  if (parsed.error) return c.json({ success: false, error: parsed.error }, 400);

  const record = await getDailyRecord(kv, date);
  const multiple = isMultiEntry(tracker);

  if (multiple) {
    const incoming = Array.isArray(parsed.value) ? parsed.value : [parsed.value];
    if (incoming.length === 0) {
      delete record.entries[trackerId];
      await saveDailyRecord(kv, record);
      return c.json({ success: true, value: [] });
    }

    const validated = incoming.map((item) => validateValue(tracker, item));
    const failed = validated.find((result) => !result.ok);
    if (failed) return c.json({ success: false, error: failed.error }, 400);

    const values = validated.map((result) => result.value);
    const maxError = enforceMaxEntries(tracker, values);
    if (maxError) return c.json({ success: false, error: maxError }, 400);

    record.entries[trackerId] = values;
    await saveDailyRecord(kv, record);
    return c.json({ success: true, value: values });
  }

  if (isEmptyValue(parsed.value)) {
    delete record.entries[trackerId];
    await saveDailyRecord(kv, record);
    return c.json({ success: true, value: null });
  }

  const validated = validateValue(tracker, parsed.value);
  if (!validated.ok) return c.json({ success: false, error: validated.error }, 400);

  record.entries[trackerId] = validated.value;
  await saveDailyRecord(kv, record);
  return c.json({ success: true, value: validated.value });
});

daily.post('/:date/:trackerId', async (c) => {
  const kv = c.env.DAYTICK_KV;
  const { date, trackerId } = c.req.param();
  const invalid = validateDateParam(c, date);
  if (invalid) return invalid;

  const tracker = await getTracker(kv, trackerId);
  if (!tracker) return c.json({ success: false, error: 'Tracker not found' }, 404);
  if (!isMultiEntry(tracker)) {
    return c.json({ success: false, error: 'Tracker does not accept multiple entries' }, 400);
  }

  const parsed = await parseValueBody(c);
  if (parsed.error) return c.json({ success: false, error: parsed.error }, 400);

  const validated = validateValue(tracker, parsed.value);
  if (!validated.ok) return c.json({ success: false, error: validated.error }, 400);

  const record = await getDailyRecord(kv, date);
  const existing = Array.isArray(record.entries[trackerId]) ? record.entries[trackerId] : [];
  const updated = [...existing, validated.value];
  const maxError = enforceMaxEntries(tracker, updated);
  if (maxError) return c.json({ success: false, error: maxError }, 400);

  record.entries[trackerId] = updated;
  await saveDailyRecord(kv, record);
  return c.json({ success: true, value: updated });
});

daily.delete('/:date/:trackerId', async (c) => {
  const kv = c.env.DAYTICK_KV;
  const { date, trackerId } = c.req.param();
  const invalid = validateDateParam(c, date);
  if (invalid) return invalid;

  const record = await getDailyRecord(kv, date);
  delete record.entries[trackerId];
  await saveDailyRecord(kv, record);
  return c.json({ success: true });
});

export default daily;
