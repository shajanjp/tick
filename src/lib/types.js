export const TRACKER_TYPES = [
  'boolean',
  'counter',
  'number',
  'time',
  'date',
  'datetime',
  'text',
  'textarea',
  'enum',
  'time-duration',
  'rating',
];

export const TRACKER_TYPE_LABELS = {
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

/**
 * Trackers that store a list of entries per day instead of a single value.
 * `maxEntriesPerDay === 0` means unlimited entries.
 */
export function isMultiEntry(tracker) {
  if (!tracker) return false;
  if (tracker.allowMultipleEntries || tracker.multiple) return true;
  if (tracker.maxEntriesPerDay === 0) return true;
  const max = Number(tracker.maxEntriesPerDay);
  return Number.isFinite(max) && max > 1;
}
