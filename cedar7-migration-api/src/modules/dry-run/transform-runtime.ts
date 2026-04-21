/**
 * Pure functions that evaluate MigrationMapping transforms against a single source row.
 * Kept separate from the mapping-engine service so Sprint 6 (Dry Run) and Sprint 7
 * (Execute) can share the exact same runtime semantics.
 */

export interface TransformContext {
  rule: string | null | undefined;
  args: unknown;
  defaultValue: string | null | undefined;
}

/**
 * Apply a transform rule to a raw source value. Returns { value, warning? }.
 * A warning is set when the transform could not be fully applied; the caller
 * decides whether to treat it as fatal.
 */
export function applyTransform(
  raw: unknown,
  ctx: TransformContext,
): { value: unknown; warning?: string } {
  const v = raw;
  const rule = ctx.rule ?? 'identity';

  try {
    switch (rule) {
      case 'identity':
        return { value: v };
      case 'trim':
        return { value: typeof v === 'string' ? v.trim() : v };
      case 'upper':
        return { value: typeof v === 'string' ? v.toUpperCase() : v };
      case 'lower':
        return { value: typeof v === 'string' ? v.toLowerCase() : v };
      case 'toBool': {
        if (typeof v === 'boolean') return { value: v };
        if (v == null) return { value: null };
        const s = String(v).trim().toLowerCase();
        if (['y', 'yes', '1', 'true', 't'].includes(s)) return { value: true };
        if (['n', 'no', '0', 'false', 'f', ''].includes(s)) return { value: false };
        return { value: null, warning: `Cannot coerce "${s}" to boolean` };
      }
      case 'toInt': {
        if (v == null) return { value: null };
        const n = Number.parseInt(String(v), 10);
        return Number.isNaN(n)
          ? { value: null, warning: `Cannot parse "${v}" as integer` }
          : { value: n };
      }
      case 'toFloat': {
        if (v == null) return { value: null };
        const n = Number.parseFloat(String(v));
        return Number.isNaN(n)
          ? { value: null, warning: `Cannot parse "${v}" as float` }
          : { value: n };
      }
      case 'toUTC': {
        if (v == null) return { value: null };
        const d = new Date(String(v));
        return Number.isNaN(d.getTime())
          ? { value: null, warning: `Cannot parse "${v}" as datetime` }
          : { value: d.toISOString() };
      }
      case 'parseDate': {
        if (v == null) return { value: null };
        const d = new Date(String(v));
        return Number.isNaN(d.getTime())
          ? { value: null, warning: `Cannot parse "${v}" as date` }
          : { value: d.toISOString().slice(0, 10) };
      }
      case 'mapEnum': {
        const map = (ctx.args as Record<string, string> | null) ?? {};
        if (v == null) return { value: null };
        const key = String(v);
        if (key in map) return { value: map[key] };
        return { value: ctx.defaultValue ?? null, warning: `No enum mapping for "${key}"` };
      }
      case 'lookup': {
        // Lookup tables are resolved during execute; dry-run just flags it.
        return { value: v, warning: 'Lookup resolved at execute time' };
      }
      case 'coalesce':
        return { value: v ?? ctx.defaultValue ?? null };
      case 'concat': {
        // concat needs multi-field context which dry-run single-row transforms
        // don't have — leave the raw value and warn.
        return { value: v, warning: 'Concat requires execute-time context' };
      }
      default:
        return { value: v, warning: `Unknown transform "${rule}"` };
    }
  } catch (e) {
    return { value: null, warning: (e as Error).message };
  }
}
