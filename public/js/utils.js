export const TYPE_LABELS = {
  boolean: 'Yes / No',
  counter: 'Counter',
  number: 'Number',
  time: 'Time',
  date: 'Date',
  datetime: 'Date & Time',
  text: 'Short Text',
  textarea: 'Long Text',
  enum: 'Choice',
  'time-duration': 'Duration',
  rating: 'Rating',
};

export const TYPE_EMOJI = {
  boolean: '✅',
  counter: '🔢',
  number: '🔢',
  time: '🕒',
  date: '📅',
  datetime: '📅',
  text: '✏️',
  textarea: '📝',
  enum: '📋',
  'time-duration': '⏱️',
  rating: '⭐',
};

export const ICON_EMOJI = {
  droplet: '💧',
  scale: '⚖️',
  smile: '🙂',
  lotus: '🧘',
  moon: '🌙',
  book: '📖',
  bed: '🛏️',
  dumbbell: '🏋️',
  sun: '☀️',
  journal: '📓',
  scissors: '✂️',
  leaf: '🌿',
  heart: '❤️',
  fire: '🔥',
  coffee: '☕',
  music: '🎵',
  run: '🏃',
  pill: '💊',
  star: '⭐',
  check: '✅',
};

export function trackerEmoji(tracker) {
  const icon = String(tracker?.icon || '').toLowerCase();
  return ICON_EMOJI[icon] || TYPE_EMOJI[tracker?.type] || '📌';
}

export function todayString() {
  return toDateString(new Date());
}

export function toDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateString(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(dateString, amount) {
  const date = parseDateString(dateString);
  date.setDate(date.getDate() + amount);
  return toDateString(date);
}

export function formatDateLong(dateString) {
  const date = parseDateString(dateString);
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  }).format(date);
}

export function formatDateShort(dateString) {
  const [, month, day] = dateString.split('-').map(Number);
  const date = parseDateString(dateString);
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
}

export function formatWeekday(dateString) {
  const date = parseDateString(dateString);
  return new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date);
}

export function isMultiEntry(tracker) {
  if (!tracker) return false;
  if (tracker.allowMultipleEntries || tracker.multiple) return true;
  if (tracker.maxEntriesPerDay === 0) return true;
  const max = Number(tracker.maxEntriesPerDay);
  return Number.isFinite(max) && max > 1;
}

export function hasValue(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  const number = Number(value);
  return Number.isInteger(number) ? String(number) : String(Math.round(number * 100) / 100);
}

export function formatEntryValue(tracker, value) {
  if (!hasValue(value)) return '';

  if (
    Array.isArray(value) &&
    tracker.type !== 'enum' &&
    !['counter', 'number', 'time-duration'].includes(tracker.type)
  ) {
    return value.map((item) => formatEntryValue(tracker, item)).join(', ');
  }

  if (tracker.type === 'enum') {
    const options = tracker.config?.options || [];
    const findLabel = (item) => {
      const option = options.find((opt) => opt.id === item || opt.label === item || opt.emoji === item);
      if (!option) return String(item);
      return `${option.emoji ? `${option.emoji} ` : ''}${option.label}`;
    };
    return Array.isArray(value) ? value.map(findLabel).join(', ') : findLabel(value);
  }

  if (tracker.type === 'boolean') return value ? 'Yes' : 'No';

  if (tracker.type === 'rating') {
    const max = Number(tracker.config?.maxRating) || 5;
    return `${'★'.repeat(Math.round(value))}${'☆'.repeat(Math.max(0, max - Math.round(value)))}`;
  }

  if (tracker.type === 'datetime') {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
  }

  if (tracker.type === 'time-duration') {
    return `${formatNumber(value)}${tracker.unit ? ` ${tracker.unit}` : ' min'}`;
  }

  if (tracker.type === 'time') return value;

  if (Array.isArray(value)) {
    return `${formatNumber(value.reduce((sum, item) => sum + (Number(item) || 0), 0))}${tracker.unit ? ` ${tracker.unit}` : ''}`;
  }

  const unit = tracker.unit ? ` ${tracker.unit}` : '';
  if (typeof value === 'number') return `${formatNumber(value)}${unit}`;
  return `${value}${unit}`;
}

export function formatSummaryValue(tracker, summary) {
  if (!summary || summary.dataPoints === 0) return '-';

  if (tracker.type === 'boolean') {
    return `${Math.round((summary.rate || 0) * 100)}%`;
  }

  if (['counter', 'number', 'rating', 'time-duration'].includes(tracker.type)) {
    const unit = tracker.unit ? ` ${tracker.unit}` : '';
    if (tracker.type === 'rating') {
      return summary.average !== undefined ? `${formatNumber(summary.average)} / ${tracker.config?.maxRating || 5}` : '-';
    }
    if (tracker.type === 'counter' || tracker.type === 'time-duration') {
      const total = summary.total !== undefined ? `${formatNumber(summary.total)}${unit}` : '-';
      return tracker.type === 'time-duration' ? total : total;
    }
    return summary.latest ? formatEntryValue(tracker, summary.latest.value) : '-';
  }

  return summary.latest ? formatEntryValue(tracker, summary.latest.value) : '-';
}

export function camelCaseId(input) {
  return String(input || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+(.)?/g, (_, char) => (char ? char.toUpperCase() : ''))
    .replace(/^[A-Z]/, (char) => char.toLowerCase())
    .slice(0, 50);
}

export function toLocalDateTimeInput(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalDateTimeInput(localString) {
  if (!localString) return null;
  const date = new Date(localString);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}
