export function formatDate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function addDays(dateString, amount) {
  const date = parseDate(dateString);
  date.setUTCDate(date.getUTCDate() + amount);
  return formatDate(date);
}

export function todayString() {
  return formatDate(new Date());
}

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthDates(monthString) {
  const [year, month] = monthString.split('-').map(Number);
  const total = daysInMonth(year, month);
  const dates = [];
  for (let day = 1; day <= total; day += 1) {
    dates.push(`${monthString}-${String(day).padStart(2, '0')}`);
  }
  return dates;
}

export function monthString(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function lastNDates(endDate, days) {
  const dates = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    dates.push(addDays(endDate, -offset));
  }
  return dates;
}
