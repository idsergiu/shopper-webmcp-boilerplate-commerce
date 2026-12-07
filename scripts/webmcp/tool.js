import { toolError } from './errors.js';
import { validateInput } from './schema.js';

export const READ_ONLY = Object.freeze({ readOnlyHint: true });

/**
 * Build a WebMCP tool definition. `run(input, {signal})` returns the result
 * object; any thrown error becomes the `{error, message}` envelope built from
 * `errorAction` (fixed text), merged with `errorExtra(input)` when given.
 */
export function defineTool({
  name, title, description, inputSchema, annotations, errorAction, errorExtra, run,
}) {
  return {
    name,
    title,
    description,
    inputSchema: inputSchema || { type: 'object', properties: {} },
    annotations: annotations || {},
    async execute(input, options = {}) {
      let args = input && typeof input === 'object' ? input : {};
      try {
        args = validateInput(args, inputSchema || { type: 'object' });
        return await run(args, options);
      } catch (error) {
        console.error(`[webmcp] ${name} failed`, error);
        return { ...toolError(error, errorAction), ...(errorExtra ? errorExtra(args) : {}) };
      }
    },
  };
}

// Reusable JSON Schema fragments.
export const FILTER_SCHEMA = {
  type: 'array',
  description: 'Filter clauses, AND-combined. Each clause has "attribute" and exactly one operator: '
    + '"eq" (exact string, e.g. {"attribute": "brand", "eq": "Nike"}), '
    + '"in" (any of a list, e.g. {"attribute": "color", "in": ["Red", "Blue"]}) or '
    + '"range" (numeric, e.g. {"attribute": "price", "range": {"from": 50, "to": 200}}). '
    + 'To filter by category use attribute "categories" with the category path (e.g. "men/tops-men"), not "category_id".',
  items: {
    type: 'object',
    properties: {
      attribute: { type: 'string', description: 'Attribute code, e.g. "color" or "categories".' },
      eq: { type: 'string', description: 'Exact value (a plain string, not an object).' },
      in: { type: 'array', items: { type: 'string' }, minItems: 1 },
      range: {
        type: 'object',
        properties: { from: { type: 'number' }, to: { type: 'number' } },
        additionalProperties: false,
      },
    },
    required: ['attribute'],
    additionalProperties: false,
  },
};

export const SORT_SCHEMA = {
  type: 'array',
  description: 'Sort criteria applied in order, e.g. [{"attribute": "price", "direction": "ASC"}].',
  items: {
    type: 'object',
    properties: {
      attribute: { type: 'string' },
      direction: { type: 'string', enum: ['ASC', 'DESC'] },
    },
    required: ['attribute', 'direction'],
  },
};

export const CONTEXT_SCHEMA = {
  type: 'object',
  description: 'Optional Live Search query context. Omit it unless you have view history. '
    + 'The shopper\'s customer group is always applied by the storefront and cannot be set.',
  properties: {
    userViewHistory: {
      type: 'array',
      description: 'Recently viewed products, e.g. [{"sku": "SKU123", "dateTime": "2026-01-01T00:00:00.000Z"}].',
      items: {
        type: 'object',
        properties: { sku: { type: 'string' }, dateTime: { type: 'string' } },
        required: ['sku', 'dateTime'],
        additionalProperties: false,
      },
    },
  },
  additionalProperties: false,
};

export const ATTRIBUTES_SCHEMA = {
  type: 'array',
  items: { type: 'string' },
};

export const ADDRESS_SCHEMA = {
  type: 'object',
  properties: {
    firstname: { type: 'string' },
    lastname: { type: 'string' },
    street: { type: 'array', items: { type: 'string' } },
    city: { type: 'string' },
    region: { type: 'string', description: 'Region name or code' },
    region_id: { type: 'integer' },
    postcode: { type: 'string' },
    country_code: { type: 'string', description: '2-letter country code, e.g. "US"' },
    telephone: { type: 'string' },
    company: { type: 'string' },
    middlename: { type: 'string' },
    prefix: { type: 'string' },
    suffix: { type: 'string' },
    fax: { type: 'string' },
    save_in_address_book: { type: 'boolean' },
  },
  required: ['firstname', 'lastname', 'street', 'city', 'postcode', 'country_code', 'telephone'],
};

export const PAYMENT_LOCATION_SCHEMA = {
  type: 'string',
  description: 'Storefront location. Case-insensitive.',
  enum: ['CHECKOUT', 'CART', 'MINICART', 'PRODUCT_DETAIL', 'ADMIN'],
  default: 'CHECKOUT',
};

const ADDRESS_FIELDS = [
  'firstname', 'lastname', 'street', 'city', 'postcode', 'telephone', 'company', 'fax',
  'middlename', 'prefix', 'suffix', 'save_in_address_book', 'country_code', 'region', 'region_id',
];

/** Copy only the known address fields into a Commerce CartAddressInput. */
export function buildAddressInput(address) {
  const input = {};
  ADDRESS_FIELDS.forEach((field) => {
    if (Object.hasOwn(address, field)) input[field] = address[field];
  });
  return input;
}

/** Keep only the named attributes on a product (no-op when `names` is empty). */
export function filterAttributes(product, names) {
  if (!names?.length || !product) return;
  product.attributes = (product.attributes || []).filter((attr) => names.includes(attr.name));
}
