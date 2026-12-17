import { Hono } from 'hono';
import { TRACKER_TYPES, isMultiEntry } from '../lib/types.js';
import { TRACKER_ID_RE, camelCaseId, slugify } from '../lib/validation.js';
import {
  ensureSeeded,
  getTracker,
  listTrackers,
  removeTracker,
  saveTracker,
} from '../lib/store.js';

const trackers = new Hono();

const DEFAULT_ANALYTICS = { aggregation: 'latest', showInDashboard: true };

function normalizeOptions(options) {
  if (!Array.isArray(options)) return [];
  return options
    .map((option) => {
      if (typeof option === 'string') {
        const id = slugify(option);
        return id ? { id, label: option, emoji: '', color: '#90A4AE' } : null;
      }
      if (!option || typeof option !== 'object') return null;
      const id = slugify(option.id || option.label);
      if (!id) return null;
      return {
        id,
        label: String(option.label || id).slice(0, 60),
        emoji: String(option.emoji || '').slice(0, 8),
        color: String(option.color || '#90A4AE'),
      };
    })
    .filter(Boolean);
}

function normalizeConfig(type, config, previousConfig = {}) {
  const source = config && typeof config === 'object' ? config : previousConfig || {};
  const normalized = { ...source };

  if (type === 'enum') {
    normalized.options = normalizeOptions(source.options || []);
    normalized.allowMultipleSelection = Boolean(source.allowMultipleSelection);
  }

  if (type === 'rating') {
    const maxRating = Number(source.maxRating);
    normalized.maxRating = Number.isFinite(maxRating) && maxRating >= 1 && maxRating <= 10 ? Math.round(maxRating) : 5;
  }

  if (type === 'counter') {
    const step = Number(source.step);
    normalized.step = Number.isFinite(step) && step > 0 ? step : 1;
  }

  const GOAL_TYPES = ['counter', 'number', 'time-duration', 'rating'];
  if (GOAL_TYPES.includes(type)) {
    const goal = Number(source.goal);
    if (source.goal !== null && source.goal !== '' && Number.isFinite(goal) && goal > 0) {
      normalized.goal = goal;
    } else {
      delete normalized.goal;
    }
  } else {
    delete normalized.goal;
  }

  return normalized;
}

function buildTracker(input, existing = null) {
  const source = input && typeof input === 'object' ? input : {};
  const isCreate = !existing;

  const rawId = source.id || existing?.id || camelCaseId(source.name || '');
  const id = isCreate ? String(rawId || '').trim() : existing.id;

  if (!TRACKER_ID_RE.test(id)) {
    return { error: 'Tracker id must start with a letter and contain only letters, numbers, dashes or underscores' };
  }

  const name = String(source.name ?? existing?.name ?? '').trim();
  if (!name) return { error: 'Tracker name is required' };
  if (name.length > 80) return { error: 'Tracker name must be 80 characters or fewer' };

  const type = source.type ?? existing?.type;
  if (!TRACKER_TYPES.includes(type)) {
    return { error: `Tracker type must be one of: ${TRACKER_TYPES.join(', ')}` };
  }

  const multipleFlag = source.allowMultipleEntries ?? source.multiple ?? existing?.allowMultipleEntries ?? false;
  const allowMultipleEntries = Boolean(multipleFlag);

  let maxEntriesPerDay;
  if (source.maxEntriesPerDay !== undefined) {
    maxEntriesPerDay = Number(source.maxEntriesPerDay);
  } else if (source.allowMultipleEntries !== undefined || source.multiple !== undefined) {
    maxEntriesPerDay = allowMultipleEntries ? 0 : 1;
  } else {
    maxEntriesPerDay = existing?.maxEntriesPerDay ?? (allowMultipleEntries ? 0 : 1);
  }
  if (!Number.isFinite(maxEntriesPerDay) || maxEntriesPerDay < 0) {
    return { error: 'maxEntriesPerDay must be zero or a positive number' };
  }
  maxEntriesPerDay = Math.floor(maxEntriesPerDay);

  const config = normalizeConfig(type, source.config, existing?.config);
  if (type === 'enum' && (!Array.isArray(config.options) || config.options.length === 0)) {
    return { error: 'Choice trackers need at least one option' };
  }

  const displayOrderRaw = source.displayOrder ?? existing?.displayOrder;
  const displayOrder = Number.isFinite(Number(displayOrderRaw)) ? Number(displayOrderRaw) : 0;

  const tracker = {
    version: existing ? (Number(existing.version) || 1) + 1 : 1,
    id,
    name,
    description: String(source.description ?? existing?.description ?? '').trim().slice(0, 200),
    icon: String(source.icon ?? existing?.icon ?? '').trim().slice(0, 40),
    category: String(source.category ?? existing?.category ?? 'General').trim().slice(0, 40) || 'General',
    displayOrder,
    type,
    unit: String(source.unit ?? existing?.unit ?? '').trim().slice(0, 20),
    allowMultipleEntries: allowMultipleEntries || isMultiEntry({ maxEntriesPerDay }),
    maxEntriesPerDay,
    required: Boolean(source.required ?? existing?.required ?? false),
    analytics: {
      ...DEFAULT_ANALYTICS,
      ...(existing?.analytics || {}),
      ...(source.analytics && typeof source.analytics === 'object' ? source.analytics : {}),
    },
    config,
  };

  return { tracker };
}

trackers.get('/', async (c) => {
  const kv = c.env.DAYTICK_KV;
  await ensureSeeded(kv);
  const all = await listTrackers(kv);
  return c.json(all);
});

trackers.post('/', async (c) => {
  const kv = c.env.DAYTICK_KV;
  await ensureSeeded(kv);

  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ success: false, error: 'Invalid JSON body' }, 400);
  }

  const built = buildTracker(body);
  if (built.error) return c.json({ success: false, error: built.error }, 400);

  const { tracker } = built;
  const existing = await getTracker(kv, tracker.id);
  if (existing) {
    return c.json({ success: false, error: `Tracker "${tracker.id}" already exists` }, 409);
  }

  if (!tracker.displayOrder) {
    const all = await listTrackers(kv);
    tracker.displayOrder = all.reduce((max, item) => Math.max(max, Number(item.displayOrder) || 0), 0) + 1;
  }

  await saveTracker(kv, tracker);
  return c.json({ success: true, tracker }, 201);
});

trackers.put('/:trackerId', async (c) => {
  const kv = c.env.DAYTICK_KV;
  const { trackerId } = c.req.param();
  const existing = await getTracker(kv, trackerId);
  if (!existing) return c.json({ success: false, error: 'Tracker not found' }, 404);

  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ success: false, error: 'Invalid JSON body' }, 400);
  }

  const built = buildTracker({ ...body, id: trackerId }, existing);
  if (built.error) return c.json({ success: false, error: built.error }, 400);

  await saveTracker(kv, built.tracker);
  return c.json({ success: true, tracker: built.tracker });
});

trackers.delete('/:trackerId', async (c) => {
  const kv = c.env.DAYTICK_KV;
  const { trackerId } = c.req.param();
  await removeTracker(kv, trackerId);
  return c.json({ success: true });
});

export default trackers;
