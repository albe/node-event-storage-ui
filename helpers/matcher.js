export const MATCHER_OPERATORS = [
  { value: '$eq', label: 'equals' },
  { value: '$in', label: 'is one of' },
  { value: '$ne', label: 'does not equal' },
  { value: '$gt', label: 'greater than' },
  { value: '$gte', label: 'at least' },
  { value: '$lt', label: 'less than' },
  { value: '$lte', label: 'at most' },
  { value: '$startsWith', label: 'starts with' }
];

// `$in` only exists in the UI. In a matcher, a list of alternatives is written as an array.
const MATCHER_OPERATOR_SET = new Set(MATCHER_OPERATORS.map(({ value }) => value).filter((value) => value !== '$in'));

export function isObjectRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOperatorMatcher(value) {
  const keys = isObjectRecord(value) ? Object.keys(value) : [];
  return keys.length > 0 && keys.every((key) => MATCHER_OPERATOR_SET.has(key));
}

/** Parses the text of a matcher. An empty text is an empty matcher. */
export function parseMatcher(text) {
  if (!text || text.trim() === '') {
    return {};
  }
  const parsed = JSON.parse(text);
  if (!isObjectRecord(parsed)) {
    throw new Error('The matcher must be a JSON object.');
  }
  return parsed;
}

/** Parses a value typed by the user as JSON, and takes anything else as a plain string. */
export function parseMatcherValue(text) {
  const value = text.trim();
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/** Splits a comma-separated list. Values that contain a comma can be put in double quotes. */
export function parseMatcherValues(text) {
  const parts = text.match(/\s*"(?:[^"\\]|\\.)*"|[^,]+/g) ?? [];
  return parts
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map(parseMatcherValue);
}

/**
 * Returns a copy of the matcher with an additional condition.
 * Comparisons of the same field are combined, any other condition for the field is replaced.
 */
export function addCondition(matcher, path, operator, value) {
  const [key, ...rest] = path;
  if (rest.length > 0) {
    const child = isObjectRecord(matcher[key]) ? matcher[key] : {};
    return { ...matcher, [key]: addCondition(child, rest, operator, value) };
  }
  if (operator === '$eq' || operator === '$in') {
    return { ...matcher, [key]: value };
  }
  const existing = isOperatorMatcher(matcher[key]) ? matcher[key] : {};
  return { ...matcher, [key]: { ...existing, [operator]: value } };
}

/** Lists the conditions of a matcher as `{ path, operator, value }`. */
export function listConditions(matcher, path = []) {
  return Object.entries(matcher).flatMap(([key, value]) => {
    const keyPath = [...path, key];
    if (isOperatorMatcher(value)) {
      return Object.entries(value).map(([operator, operand]) => ({ path: keyPath, operator, value: operand }));
    }
    if (isObjectRecord(value)) {
      return listConditions(value, keyPath);
    }
    return [{ path: keyPath, operator: Array.isArray(value) ? '$in' : '$eq', value }];
  });
}

/** Returns a copy of the matcher without the given condition and without objects that become empty by that. */
export function removeCondition(matcher, { path, operator }) {
  const [key, ...rest] = path;
  const { [key]: child, ...others } = matcher;
  let remaining = {};
  if (rest.length > 0) {
    remaining = removeCondition(child, { path: rest, operator });
  } else if (isOperatorMatcher(child)) {
    remaining = Object.fromEntries(Object.entries(child).filter(([name]) => name !== operator));
  }
  return Object.keys(remaining).length > 0 ? { ...matcher, [key]: remaining } : others;
}
