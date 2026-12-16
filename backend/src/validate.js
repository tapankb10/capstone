import { z } from 'zod';
import { badRequest } from './errors.js';

/** Parses `data` with a zod schema or throws a 400 AppError with field-level details. */
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const err = badRequest('Validation failed', 'VALIDATION_ERROR');
  err.details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  throw err;
}

export const idParam = z.coerce.number().int().positive().max(2147483647);

export function parseId(value) {
  return parse(idParam, value);
}
