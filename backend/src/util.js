export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export const cleanText = (value, max = 200) => String(value ?? '').trim().slice(0, max);

export function parseId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function optionalId(value, field) {
  if (value === undefined || value === '') return undefined;
  const id = parseId(value);
  if (id === null) throw new HttpError(400, `Invalid ${field}`);
  return id;
}

export function optionalPrice(value, field) {
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new HttpError(400, `Invalid ${field}`);
  return n;
}
