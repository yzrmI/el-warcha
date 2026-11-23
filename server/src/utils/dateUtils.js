const { AppError } = require('../middleware/errorHandler');

/**
 * Converts an ISO-8601 date-time string or Date into a MySQL DATETIME string
 * formatted as 'YYYY-MM-DD HH:MM:SS' (UTC).
 */
function formatMysqlDatetime(value, fieldName = 'date-time') {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(`Invalid ${fieldName} format`, 400, 'INVALID_DATETIME');
  }

  return date.toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Returns a MySQL DATETIME string set `days` ahead of the current UTC timestamp.
 */
function addDaysToNowMysql(days = 7) {
  const ms = Number(days) * 24 * 60 * 60 * 1000;
  return formatMysqlDatetime(new Date(Date.now() + ms), 'expires_at');
}

module.exports = {
  formatMysqlDatetime,
  addDaysToNowMysql,
};
