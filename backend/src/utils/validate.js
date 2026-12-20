'use strict';

/**
 * Small input validators (NFR-08). Each returns an error message or null.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9\s-]{7,20}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const isString = (v) => typeof v === 'string';

const validators = {
  name(v) {
    if (!isString(v) || v.trim().length < 2 || v.trim().length > 100) {
      return 'Name must be between 2 and 100 characters';
    }
    if (/[<>]/.test(v)) return 'Name contains invalid characters';
    return null;
  },
  email(v) {
    if (!isString(v) || v.length > 255 || !EMAIL_RE.test(v.trim())) return 'A valid email is required';
    return null;
  },
  password(v) {
    if (!isString(v) || v.length < 8 || v.length > 128) {
      return 'Password must be between 8 and 128 characters';
    }
    if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return 'Password must contain letters and numbers';
    return null;
  },
  phone(v) {
    if (v === undefined || v === null || v === '') return null;
    if (!isString(v) || !PHONE_RE.test(v.trim())) return 'Phone number is not valid';
    return null;
  },
  date(v) {
    if (!isString(v) || !DATE_RE.test(v)) return 'Date must use the YYYY-MM-DD format';
    return null;
  },
  time(v) {
    if (!isString(v) || !TIME_RE.test(v)) return 'Time must use the HH:MM format';
    return null;
  },
  reason(v) {
    if (!isString(v) || v.trim().length < 3 || v.trim().length > 500) {
      return 'Reason must be between 3 and 500 characters';
    }
    return null;
  },
};

/**
 * Runs the named validators against body fields.
 * @returns {string[]} list of error messages (empty when valid)
 */
function validate(body, fields) {
  const source = body || {};
  return fields
    .map((field) => validators[field](source[field]))
    .filter(Boolean);
}

module.exports = { validate, validators };
