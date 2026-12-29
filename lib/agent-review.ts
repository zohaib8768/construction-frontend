// Turns a proposed action's inputs into plain-language rows a person can verify.
// Internal identifiers (UUIDs, hashes, *_id keys) are left to the technical details.

export type ReviewRow = {label: string; value: string};
export type ReviewSection = {title: string; rows: ReviewRow[]};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH = /^[0-9a-f]{32,}$/i;
const INTERNAL_KEY = /(^|_)(id|ids|uuid|hash|sha256|checksum|token)$/i;
const MAX_ROWS = 40;
const MAX_LIST_ITEMS = 6;
// Counts and ratios never take an object's length unit.
const UNITLESS_KEY = /(storeys|stories|floors|levels|count|number|quantity|qty|percent|ratio|days|hours|year)/i;

function label(key: string) {
  const text = key.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function internal(key: string, value: unknown) {
  return INTERNAL_KEY.test(key) || (typeof value === "string" && (UUID.test(value) || HASH.test(value)));
}

function scalar(value: unknown, unit?: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number" || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value))) {
    const number = Number(value);
    const text = Number.isFinite(number) ? number.toLocaleString(undefined, {maximumFractionDigits: 4}) : String(value);
    return unit ? `${text} ${unit}` : text;
  }
  if (typeof value === "string") return value;
  return null;
}

function itemName(item: unknown) {
  if (typeof item !== "object" || item === null) return scalar(item);
  const record = item as Record<string, unknown>;
  for (const key of ["name", "title", "label", "code", "description"]) {
    const value = scalar(record[key]);
    if (value && !internal(key, value)) return value;
  }
  return null;
}

function listValue(items: unknown[]) {
  const visible = items.filter(item => !(typeof item === "string" && internal("", item)));
  if (!visible.length) return null;
  const names = visible.map(itemName).filter((name): name is string => !!name);
  if (names.length === visible.length) {
    const shown = names.slice(0, MAX_LIST_ITEMS).join(", ");
    return names.length > MAX_LIST_ITEMS ? `${shown} and ${names.length - MAX_LIST_ITEMS} more` : shown;
  }
  return `${visible.length} item${visible.length === 1 ? "" : "s"}`;
}

function collect(value: Record<string, unknown>, prefix: string, rows: ReviewRow[]) {
  // A sibling "unit" (e.g. plot.unit = "m") qualifies every numeric value in the object.
  const unit = typeof value.unit === "string" && Object.keys(value).length > 1 ? value.unit : undefined;
  for (const [key, item] of Object.entries(value)) {
    if (unit && key === "unit") continue;
    if (internal(key, item)) continue;
    const name = prefix ? `${prefix} · ${label(key)}` : label(key);
    if (Array.isArray(item)) {
      const text = listValue(item);
      if (text) rows.push({label: name, value: text});
    } else if (typeof item === "object" && item !== null) {
      const measure = item as Record<string, unknown>;
      const keys = Object.keys(measure).sort().join(",");
      if (keys === "unit,value" && typeof measure.unit === "string") {
        const text = scalar(measure.value, measure.unit);
        if (text) rows.push({label: name, value: text});
      } else collect(measure, name, rows);
    } else {
      const text = scalar(item, unit && !UNITLESS_KEY.test(key) && !Number.isInteger(item) ? unit : undefined);
      if (text) rows.push({label: name, value: text});
    }
  }
}

export function reviewSections(args: unknown): ReviewSection[] {
  if (typeof args !== "object" || args === null) return [];
  const {body, query} = args as {body?: unknown; query?: unknown};
  const sections: ReviewSection[] = [];
  const main: ReviewRow[] = [];
  for (const source of [query, body]) {
    if (typeof source !== "object" || source === null || Array.isArray(source)) continue;
    for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
      if (internal(key, value)) continue;
      if (typeof value === "object" && value !== null && !Array.isArray(value)) {
        const rows: ReviewRow[] = [];
        collect(value as Record<string, unknown>, "", rows);
        if (rows.length) sections.push({title: label(key), rows});
      } else if (Array.isArray(value)) {
        const text = listValue(value);
        if (text) main.push({label: label(key), value: text});
      } else {
        const text = scalar(value);
        if (text) main.push({label: label(key), value: text});
      }
    }
  }
  if (Array.isArray(body)) {
    const text = listValue(body);
    if (text) main.push({label: "Items", value: text});
  }
  const all = main.length ? [{title: "", rows: main}, ...sections] : sections;
  let budget = MAX_ROWS;
  return all.map(section => {
    const rows = section.rows.slice(0, Math.max(budget, 0));
    budget -= rows.length;
    return {...section, rows};
  }).filter(section => section.rows.length);
}
