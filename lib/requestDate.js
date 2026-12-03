/**
 * requestedDate is an instant, including legacy SQL / timezone-less ISO in UTC.
 * Form Date objects already represent the chosen local time: never shift them.
 * No implicit SQL parsing, fixed timezone, or suffix appended to an explicit offset.
 * @param {Date | string | null | undefined} value
 * @returns {Date | null} Null for missing, unsupported, or invalid dates.
 */
export function parseRequestDate(value) {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? new Date(value.getTime()) : null;
  }
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/);
  if (!match) return null;
  const [, year, month, day, hour = '00', minute = '00', second = '00', fraction = '', zone] = match;
  const milliseconds = Number(fraction.padEnd(3, '0').slice(0, 3));
  if (Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > 31
    || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return null;

  // Component construction also handles years 0000–0099 without Date.UTC's 1900 rule.
  const date = new Date(0);
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  date.setUTCHours(Number(hour), Number(minute), Number(second), milliseconds);
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1
    || date.getUTCDate() !== Number(day)) return null;

  if (zone && zone !== 'Z') {
    const offset = zone.slice(1).replace(':', '');
    const offsetHours = Number(offset.slice(0, 2));
    const offsetMinutes = Number(offset.slice(2));
    if (offsetHours > 23 || offsetMinutes > 59) return null;
    const direction = zone[0] === '+' ? 1 : -1;
    date.setTime(date.getTime() - direction * (offsetHours * 60 + offsetMinutes) * 60000);
  }
  return Number.isFinite(date.getTime()) ? date : null;
}

/** @param {Date | string | null | undefined} value */
export function formatRequestDate(value) {
  const date = parseRequestDate(value);
  if (!date) return '';
  const pad = number => String(number).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${String(date.getFullYear()).padStart(4, '0')} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
