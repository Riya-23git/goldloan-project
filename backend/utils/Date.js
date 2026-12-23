// utils/dateUtils.js
const TIMEZONE = process.env.TIMEZONE || 'Asia/Kolkata';

function isValidDate(d) {
  return d instanceof Date && !isNaN(d);
}

// Format any date to YYYY-MM-DD in specified timezone
function formatYMD(date) {
  if (!date) return null;
  const d = date instanceof Date ? date : new Date(date);
  if (!isValidDate(d)) return null;
  return d.toLocaleDateString('en-CA', { timeZone: TIMEZONE });
}

// Get today's date in the specified timezone
function getTodayInTimezone() {
  return new Date().toLocaleDateString('en-CA', { timeZone: TIMEZONE });
}

// Parse a YYYY-MM-DD string as a date in the target timezone (as midnight start-of-day)
function parseDateAsTimezone(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [year, month, day] = dateStr.split('-').map(Number);
  // Create a Date that represents midnight in the target timezone
  const isoStr = `${dateStr}T00:00:00`;
  const localStr = new Date(isoStr).toLocaleString('en-US', { timeZone: TIMEZONE });
  return new Date(localStr + ' GMT');
}

// Calculate elapsed days between two dates in the same timezone
function getElapsedDays(startDate, endDate = new Date()) {
  const start = startDate instanceof Date ? startDate : parseDateAsTimezone(startDate);
  const end = endDate instanceof Date ? endDate : parseDateAsTimezone(endDate);
  if (!start || !end) return 0;
  const diffTime = end - start;
  return Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
}

// Add days to a date (in timezone context)
function addDaysToDate(dateStr, days) {
  const d = parseDateAsTimezone(dateStr);
  if (!d) return null;
  d.setDate(d.getDate() + days);
  return formatYMD(d);
}

const formatToLocalDateTime = (dbDateTime) => {
  console.log('dbDateTime:',dbDateTime)
  if (!dbDateTime) return "—";

  // Convert "YYYY-MM-DD HH:mm:ss" → "YYYY-MM-DDTHH:mm:ss"
  const isoString = dbDateTime.replace(" ", "T");

  const date = new Date(isoString);

  return date.toLocaleString(); // ✅ system local date & time
};

function addDate(dateStr, tenure, period) {
  // Parse the input date string
  console.log(dateStr, tenure, period)
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day); // month is 0-indexed in JS

  switch (period) {
    case 'D': // Days
      date.setDate(date.getDate() + tenure);
      break;
    case 'M': // Months
      date.setMonth(date.getMonth() + tenure);
      break;
    case 'Y': // Years
      date.setFullYear(date.getFullYear() + tenure);
      break;
    default:
      throw new Error("Period must be 'D', 'M', or 'Y'");
  }

  // Format back to YYYY-MM-DD
  const pad = (n) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function subtractDate(dateStr, tenure, period) {
  // Parse input date
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day); // month is 0-indexed

  switch (period.toUpperCase()) {
    case 'D': // Subtract days
      date.setDate(date.getDate() - tenure);
      break;
    case 'M': // Subtract months
      date.setMonth(date.getMonth() - tenure);
      break;
    case 'Y': // Subtract years
      date.setFullYear(date.getFullYear() - tenure);
      break;
    default:
      throw new Error("Period must be 'D', 'M', or 'Y'");
  }

  // Format back to YYYY-MM-DD
  const pad = (n) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Returns today's date in IST (YYYY-MM-DD)
 */
function getTodayIST() {
  const now = new Date();

  return now.toLocaleDateString("en-CA", {
    timeZone: TIMEZONE,
  });
}



module.exports = {
  formatYMD,
  getTodayInTimezone,
  parseDateAsTimezone,
  getElapsedDays,
  addDaysToDate,
  TIMEZONE,
  formatToLocalDateTime,
  addDate,
  subtractDate,
  getTodayIST
};