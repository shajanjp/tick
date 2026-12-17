const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidDateString(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isValidTimeString(value) {
  return typeof value === 'string' && TIME_RE.test(value);
}

export function slugify(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function camelCaseId(input) {
  return String(input || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+(.)?/g, (_, char) => (char ? char.toUpperCase() : ''))
    .replace(/^[A-Z]/, (char) => char.toLowerCase())
    .slice(0, 50);
}

export const TRACKER_ID_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,49}$/;

function enumOptionIds(tracker) {
  const options = tracker?.config?.options;
  if (!Array.isArray(options)) return [];
  return options.map((option) => (typeof option === 'string' ? option : option?.id)).filter(Boolean);
}

/**
 * Validate and normalize a single tracker value.
 * Returns { ok, value } or { ok: false, error }.
 */
export function validateValue(tracker, value) {
  const type = tracker.type;

  switch (type) {
    case 'boolean':
      if (typeof value !== 'boolean') {
        return { ok: false, error: 'Value must be true or false' };
      }
      return { ok: true, value };

    case 'counter': {
      const number = Number(value);
      if (!Number.isFinite(number) || number < 0) {
        return { ok: false, error: 'Value must be a non-negative number' };
      }
      return { ok: true, value: number };
    }

    case 'number': {
      const number = Number(value);
      if (!Number.isFinite(number)) {
        return { ok: false, error: 'Value must be a number' };
      }
      return { ok: true, value: number };
    }

    case 'time':
      if (!isValidTimeString(value)) {
        return { ok: false, error: 'Value must be a time in HH:MM format' };
      }
      return { ok: true, value };

    case 'date':
      if (!isValidDateString(value)) {
        return { ok: false, error: 'Value must be a date in YYYY-MM-DD format' };
      }
      return { ok: true, value };

    case 'datetime': {
      if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
        return { ok: false, error: 'Value must be a valid ISO date-time' };
      }
      return { ok: true, value };
    }

    case 'text': {
      if (typeof value !== 'string') {
        return { ok: false, error: 'Value must be text' };
      }
      const trimmed = value.trim();
      if (trimmed.length > 500) {
        return { ok: false, error: 'Text must be 500 characters or fewer' };
      }
      return { ok: true, value: trimmed };
    }

    case 'textarea': {
      if (typeof value !== 'string') {
        return { ok: false, error: 'Value must be text' };
      }
      const trimmed = value.trim();
      if (trimmed.length > 10000) {
        return { ok: false, error: 'Text must be 10000 characters or fewer' };
      }
      return { ok: true, value: trimmed };
    }

    case 'enum': {
      const optionIds = enumOptionIds(tracker);
      const validScalar = (item) => {
        if (typeof item !== 'string') return false;
        if (optionIds.length === 0) return true;
        // Accept option id, label, or emoji for flexibility.
        return tracker.config.options.some((option) => {
          if (typeof option === 'string') return option === item;
          return option.id === item || option.label === item || option.emoji === item;
        });
      };

      if (Array.isArray(value)) {
        if (!value.every(validScalar)) {
          return { ok: false, error: 'One or more choices are invalid' };
        }
        return { ok: true, value };
      }
      if (!validScalar(value)) {
        return { ok: false, error: 'Choice is not a valid option' };
      }
      return { ok: true, value };
    }

    case 'time-duration': {
      const number = Number(value);
      if (!Number.isFinite(number) || number < 0) {
        return { ok: false, error: 'Duration must be a non-negative number of minutes' };
      }
      return { ok: true, value: number };
    }

    case 'rating': {
      const maxRating = Number(tracker?.config?.maxRating) || 5;
      const number = Number(value);
      if (!Number.isFinite(number) || number < 1 || number > maxRating) {
        return { ok: false, error: `Rating must be between 1 and ${maxRating}` };
      }
      return { ok: true, value: number };
    }

    default:
      return { ok: false, error: `Unsupported tracker type: ${type}` };
  }
}

export function isEmptyValue(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}
