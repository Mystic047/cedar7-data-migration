/** Lightweight type compatibility matrix. Used by TypeConversionService to suggest/validate transforms. */

export type TypeFamily =
  | 'string'
  | 'integer'
  | 'decimal'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'binary'
  | 'json'
  | 'unknown';

const STRING_HINTS = ['char', 'text', 'string', 'clob', 'nvarchar', 'varchar', 'uuid'];
const INT_HINTS = ['int', 'serial', 'bigint', 'smallint', 'tinyint'];
const DECIMAL_HINTS = ['decimal', 'numeric', 'money', 'float', 'real', 'double'];
const BOOL_HINTS = ['bool', 'bit'];
const DATETIME_HINTS = ['timestamp', 'datetime', 'datetimeoffset', 'datetime2'];
const DATE_HINTS = ['date'];
const BINARY_HINTS = ['blob', 'bytea', 'binary', 'varbinary', 'image'];
const JSON_HINTS = ['json', 'jsonb'];

export function classifyType(dataType: string | undefined | null): TypeFamily {
  if (!dataType) return 'unknown';
  const t = dataType.toLowerCase();
  if (JSON_HINTS.some((h) => t.includes(h))) return 'json';
  if (BINARY_HINTS.some((h) => t.includes(h))) return 'binary';
  if (DATETIME_HINTS.some((h) => t.includes(h))) return 'datetime';
  if (DATE_HINTS.some((h) => t.includes(h))) return 'date';
  if (BOOL_HINTS.some((h) => t === h || t.includes(h))) return 'boolean';
  if (DECIMAL_HINTS.some((h) => t.includes(h))) return 'decimal';
  if (INT_HINTS.some((h) => t.includes(h))) return 'integer';
  if (STRING_HINTS.some((h) => t.includes(h))) return 'string';
  return 'unknown';
}

/** Returns a transform id hint for a source→target family conversion, or 'identity' when compatible. */
export function suggestTransform(src: TypeFamily, tgt: TypeFamily): string {
  if (src === tgt) return 'identity';
  if (tgt === 'string') return 'identity';
  if (src === 'string' && tgt === 'integer') return 'toInt';
  if (src === 'string' && tgt === 'decimal') return 'toFloat';
  if (src === 'string' && tgt === 'boolean') return 'toBool';
  if (src === 'string' && (tgt === 'date' || tgt === 'datetime')) return 'parseDate';
  if (src === 'date' && tgt === 'datetime') return 'toUTC';
  if (src === 'datetime' && tgt === 'date') return 'parseDate';
  if (src === 'integer' && tgt === 'decimal') return 'identity';
  return 'identity';
}

/** Are two families compatible without a transform? */
export function isCompatible(src: TypeFamily, tgt: TypeFamily): boolean {
  if (src === tgt) return true;
  if (tgt === 'string') return true;
  if (src === 'integer' && tgt === 'decimal') return true;
  if (src === 'unknown' || tgt === 'unknown') return true;
  return false;
}
