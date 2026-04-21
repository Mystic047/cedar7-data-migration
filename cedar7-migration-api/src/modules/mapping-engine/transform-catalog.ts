/** Catalog of supported transform rules. Kept in one place so both the API and UI can reference it. */

export interface TransformDefinition {
  id: string;
  label: string;
  description: string;
  /** If this transform needs extra configuration (stored in MigrationMapping.transformArgs). */
  argsSchema?: 'enum-map' | 'lookup-table' | 'format-string' | 'none';
}

export const TRANSFORM_CATALOG: TransformDefinition[] = [
  { id: 'identity', label: 'Identity (copy)', description: 'Copy the source value unchanged.', argsSchema: 'none' },
  { id: 'trim', label: 'Trim whitespace', description: 'Trim leading/trailing whitespace.', argsSchema: 'none' },
  { id: 'upper', label: 'Upper-case', description: 'Convert string to UPPERCASE.', argsSchema: 'none' },
  { id: 'lower', label: 'Lower-case', description: 'Convert string to lowercase.', argsSchema: 'none' },
  { id: 'toBool', label: 'Parse boolean', description: 'Parse "Y"/"N", "1"/"0", "true"/"false" to boolean.', argsSchema: 'none' },
  { id: 'toInt', label: 'Parse integer', description: 'Parse string to integer.', argsSchema: 'none' },
  { id: 'toFloat', label: 'Parse float', description: 'Parse string to float.', argsSchema: 'none' },
  { id: 'toUTC', label: 'Convert to UTC', description: 'Parse a datetime and serialize as ISO-8601 UTC.', argsSchema: 'format-string' },
  { id: 'parseDate', label: 'Parse date', description: 'Parse string using a format and emit ISO date.', argsSchema: 'format-string' },
  { id: 'mapEnum', label: 'Enum map', description: 'Map source enum values to target enum values.', argsSchema: 'enum-map' },
  { id: 'lookup', label: 'Lookup table', description: 'Resolve value against a named lookup table.', argsSchema: 'lookup-table' },
  { id: 'coalesce', label: 'Coalesce (default)', description: 'Use the source value if not null, otherwise the default value.', argsSchema: 'none' },
  { id: 'concat', label: 'Concat fields', description: 'Concatenate multiple source fields.', argsSchema: 'format-string' },
];

export function isKnownTransform(id: string): boolean {
  return TRANSFORM_CATALOG.some((t) => t.id === id);
}
