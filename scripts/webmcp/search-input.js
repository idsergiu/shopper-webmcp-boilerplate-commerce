import { events } from '@dropins/tools/event-bus.js';
import { ToolRequestError } from './errors.js';

// Live Search "NOT LOGGED IN" group, also the storefront's default (scripts/initializers).
const DEFAULT_CUSTOMER_GROUP = 'b6589fc6ab0dc82cf12099d1c2d40ab994e8410c';

const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const isScalar = (value) => ['string', 'number', 'boolean'].includes(typeof value);
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** The shopper's customer group, as set by the storefront on the Catalog Service client. */
export function getCustomerGroup() {
  return events.lastPayload('commerce/customer-context')?.customerGroupId || DEFAULT_CUSTOMER_GROUP;
}

/**
 * Validate agent-supplied filter clauses into Live Search SearchClauseInput.
 * Scalars are coerced to the strings Live Search expects; anything else is
 * rejected with a message naming the clause, so the agent can correct it.
 */
export function normalizeFilter(filter) {
  if (filter == null) return undefined;
  if (!Array.isArray(filter)) throw new ToolRequestError('filter must be an array of clauses');
  return filter.map((clause, index) => {
    const at = `filter[${index}]`;
    if (!isPlainObject(clause)) throw new ToolRequestError(`${at} must be an object`);
    if (typeof clause.attribute !== 'string' || !clause.attribute) {
      throw new ToolRequestError(`${at}.attribute must be a non-empty string`);
    }
    const operators = ['eq', 'in', 'range'].filter((op) => clause[op] != null);
    if (operators.length !== 1) {
      throw new ToolRequestError(`${at} must have exactly one of "eq", "in" or "range"`);
    }
    const [op] = operators;
    const value = clause[op];
    if (op === 'eq') {
      if (!isScalar(value)) throw new ToolRequestError(`${at}.eq must be a string, e.g. "Red"`);
      return { attribute: clause.attribute, eq: String(value) };
    }
    if (op === 'in') {
      if (!Array.isArray(value) || !value.length || !value.every(isScalar)) {
        throw new ToolRequestError(`${at}.in must be a non-empty array of strings`);
      }
      return { attribute: clause.attribute, in: value.map(String) };
    }
    if (!isPlainObject(value)
      || (value.from == null && value.to == null)
      || (value.from != null && !isFiniteNumber(value.from))
      || (value.to != null && !isFiniteNumber(value.to))) {
      throw new ToolRequestError(`${at}.range must be {"from": number, "to": number}`);
    }
    const range = {};
    if (value.from != null) range.from = value.from;
    if (value.to != null) range.to = value.to;
    return { attribute: clause.attribute, range };
  });
}

/** Validate agent-supplied sort criteria into Live Search ProductSearchSortInput. */
export function normalizeSort(sort) {
  if (sort == null) return undefined;
  if (!Array.isArray(sort)) throw new ToolRequestError('sort must be an array');
  return sort.map((entry, index) => {
    const direction = typeof entry?.direction === 'string' ? entry.direction.toUpperCase() : null;
    if (typeof entry?.attribute !== 'string' || !entry.attribute || !['ASC', 'DESC'].includes(direction)) {
      throw new ToolRequestError(`sort[${index}] must be {"attribute": string, "direction": "ASC" | "DESC"}`);
    }
    return { attribute: entry.attribute, direction };
  });
}

/**
 * Live Search QueryContextInput. `customerGroup` is required by Live Search and
 * always comes from the storefront session: an agent cannot query as another
 * group (which could expose that group's prices).
 */
export function buildSearchContext(context) {
  if (context != null && !isPlainObject(context)) {
    throw new ToolRequestError('context must be an object');
  }
  const result = { customerGroup: getCustomerGroup() };
  const history = context?.userViewHistory;
  if (history != null) {
    if (!Array.isArray(history) || !history.every(
      (entry) => typeof entry?.sku === 'string' && typeof entry?.dateTime === 'string',
    )) {
      throw new ToolRequestError(
        'context.userViewHistory must be [{"sku": string, "dateTime": ISO 8601 string}]',
      );
    }
    result.userViewHistory = history.map(({ sku, dateTime }) => ({ sku, dateTime }));
  }
  return result;
}
