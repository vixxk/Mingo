/**
 * Extracts a numeric epoch timestamp from the first valid date/timestamp key on an item.
 */
export function getLatestTimestamp(item, fields = ['createdAt', 'updatedAt']) {
  if (!item || typeof item !== 'object') return 0
  for (const field of fields) {
    const val = item[field]
    if (val === undefined || val === null || val === '') continue
    const ts = new Date(val).getTime()
    if (!Number.isNaN(ts)) return ts
  }
  return 0
}

/**
 * Returns a new array sorted descending by timestamp so the latest item always appears first.
 */
export function sortByLatest(items, fields = ['createdAt', 'updatedAt']) {
  if (!Array.isArray(items)) return []
  return items
    .slice()
    .sort((a, b) => getLatestTimestamp(b, fields) - getLatestTimestamp(a, fields))
}

