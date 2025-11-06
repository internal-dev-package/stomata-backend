// src/utils/validate.js
export function requireFields(body, fields = []) {
  const missing = fields.filter((path) => get(body, path) === undefined || get(body, path) === null || get(body, path) === "");
  if (missing.length) {
    const err = new Error(`Missing required field(s): ${missing.join(", ")}`);
    err.status = 400;
    throw err;
  }
}

export function requireEnum(body, path, allowed = []) {
  const v = get(body, path);
  if (!allowed.includes(v)) {
    const err = new Error(`Invalid value for "${path}": "${v}". Allowed: ${allowed.join(", ")}`);
    err.status = 400;
    throw err;
  }
}

export function requireNumber(body, path, { min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY } = {}) {
  const raw = get(body, path);
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    const err = new Error(`Field "${path}" must be a number`);
    err.status = 400;
    throw err;
  }
  if (n < min || n > max) {
    const err = new Error(`Field "${path}" must be between ${min} and ${max}`);
    err.status = 400;
    throw err;
  }
}

// tiny lodash.get
function get(obj, path) {
  return String(path).split(".").reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
}
