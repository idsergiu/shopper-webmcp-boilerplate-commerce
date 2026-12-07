/* eslint-disable max-classes-per-file */
// Error envelopes returned by WebMCP tools.
//
// Tool results go straight into the calling agent's context, so upstream text
// (HTTP bodies, GraphQL error messages, exception strings) is never returned:
// it is a prompt-injection channel. Every error is reduced to a code from a
// fixed set and a message written here. The only upstream text returned is a
// Commerce business message (refused order, cart user_errors, client-error
// GraphQL categories), cleaned and capped, in a separate `upstream_message`.

export class ToolRequestError extends Error {
  /** Error whose message is fixed text written in this repo. */
  constructor(message, code = 'invalid_request') {
    super(message);
    this.code = code;
  }
}

export class GatewayError extends Error {
  /** An Adobe API gateway error body (`error_code`), or a non-GraphQL body. */
  constructor(gatewayCode) {
    super('Gateway error');
    this.gatewayCode = gatewayCode;
  }
}

export class GraphQLQueryError extends Error {
  constructor(errors) {
    super(`GraphQL errors: ${errors.length} error(s)`);
    this.errors = errors;
  }
}

export class PlaceOrderError extends Error {
  constructor(codes, messages = []) {
    super('Order placement failed');
    this.codes = codes;
    this.messages = messages;
  }
}

const UPSTREAM_MESSAGE_MAX_CHARS = 200;
const UPSTREAM_MESSAGES_MAX_CHARS = 500;

/**
 * Normalize a Commerce business message: drop control/format characters,
 * collapse whitespace and cap the length. Returns null when nothing is left.
 */
export function cleanUpstreamMessage(text, maxChars = UPSTREAM_MESSAGE_MAX_CHARS) {
  if (typeof text !== 'string') return null;
  let cleaned = text
    .replace(/\s/gu, ' ')
    .replace(/\p{C}/gu, '')
    .split(' ')
    .filter(Boolean)
    .join(' ');
  if (cleaned.length > maxChars) {
    cleaned = `${cleaned.slice(0, maxChars - 1).trimEnd()}\u2026`;
  }
  return cleaned || null;
}

function joinUpstreamMessages(messages) {
  const unique = [];
  (messages || []).forEach((message) => {
    const cleaned = cleanUpstreamMessage(message);
    if (cleaned && !unique.includes(cleaned)) unique.push(cleaned);
  });
  return cleanUpstreamMessage(unique.join('; '), UPSTREAM_MESSAGES_MAX_CHARS);
}

// Magento GraphQL exception categories (extensions.category).
const GRAPHQL_CATEGORIES = {
  'graphql-input': ['invalid_input', 'the request was rejected as invalid input'],
  'graphql-no-such-entity': ['not_found', 'a requested entity was not found'],
  'graphql-authorization': ['unauthorized', 'the request is not authorized'],
  'graphql-authentication': ['unauthenticated', 'the shopper is not signed in or the session expired'],
  'graphql-already-exists': ['already_exists', 'the entity already exists'],
};

// Magento PlaceOrderErrorCodes.
const PLACE_ORDER_CODES = {
  CART_NOT_FOUND: 'the cart was not found',
  CART_NOT_ACTIVE: 'the cart is no longer active',
  GUEST_EMAIL_MISSING: 'the guest email is missing',
  UNABLE_TO_PLACE_ORDER: 'the order could not be placed',
  UNDEFINED: 'the order could not be placed',
};

// Magento CartUserInputErrorType.
export const CART_USER_ERROR_MESSAGES = {
  PRODUCT_NOT_FOUND: 'The product was not found.',
  NOT_SALABLE: 'The product is not available for sale.',
  INSUFFICIENT_STOCK: 'The requested quantity is not available.',
  COULD_NOT_FIND_CART_ITEM: 'The cart item was not found.',
  REQUIRED_PARAMETER_MISSING: 'A required option is missing.',
  INVALID_PARAMETER_VALUE: 'An option or quantity value is invalid.',
  PERMISSION_DENIED: 'The operation is not permitted for this cart.',
  UNDEFINED: 'The item could not be added to the cart.',
};

/** Replace Magento cart `user_errors` messages with fixed text. */
export function sanitizeCartUserErrors(userErrors) {
  return (userErrors || []).map((error) => {
    const rawCode = error && typeof error === 'object' ? error.code : undefined;
    const code = Object.hasOwn(CART_USER_ERROR_MESSAGES, rawCode) ? rawCode : 'UNDEFINED';
    const entry = { code, message: CART_USER_ERROR_MESSAGES[code] };
    const upstream = cleanUpstreamMessage(error?.message);
    if (upstream) entry.upstream_message = upstream;
    return entry;
  });
}

const NO_SEARCH_INDEX = [
  'no_search_index',
  'Live Search has no index for this store view, so search, facets and category '
    + 'search are unavailable; retrying will not help, but product_data and '
    + 'categories_data may still work',
];
const TENANT_NOT_FOUND = [
  'tenant_not_found',
  'the Commerce service does not recognize this storefront\'s environment id',
];

// Gateway GraphQL validation: a variable has the wrong type.
const INVALID_ARGUMENT = [
  'invalid_request',
  'an argument has the wrong type or shape; check it against the tool input schema',
];

function graphqlCategory(error) {
  const category = error?.extensions?.category;
  return typeof category === 'string' ? category : null;
}

function graphqlMapping(error) {
  const category = graphqlCategory(error);
  if (Object.hasOwn(GRAPHQL_CATEGORIES, category)) return GRAPHQL_CATEGORIES[category];
  const extensions = error?.extensions;
  if (!extensions || typeof extensions !== 'object') return null;
  // Live Search: errorCode 1001 "No index was found for this request".
  if (extensions.service === 'search' && extensions.errorCode === 1001) return NO_SEARCH_INDEX;
  if (extensions.code === 'tenant_not_found') return TENANT_NOT_FOUND;
  if (extensions.code === 'VALIDATION_INVALID_TYPE_VARIABLE') return INVALID_ARGUMENT;
  return null;
}

function graphqlError(errors) {
  const mapped = new Set((errors || []).map(graphqlMapping));
  if (mapped.size === 1 && !mapped.has(null)) return [...mapped][0];
  return ['upstream_error', 'the upstream service reported an error'];
}

// Adobe API gateway (Catalog Service, Live Search) `error_code` values.
const GATEWAY_CODES = {
  403000: ['missing_api_key', 'the storefront is missing the Catalog Service API key'],
  403003: ['invalid_api_key', 'the storefront\'s Catalog Service API key was rejected'],
};

function classify(error) {
  if (error instanceof ToolRequestError) return [error.code, error.message];
  if (error instanceof PlaceOrderError) {
    const reasons = [];
    (error.codes || []).forEach((rawCode) => {
      const code = Object.hasOwn(PLACE_ORDER_CODES, rawCode) ? rawCode : 'UNDEFINED';
      if (!reasons.includes(PLACE_ORDER_CODES[code])) reasons.push(PLACE_ORDER_CODES[code]);
    });
    return ['order_not_placed', reasons.join('; ') || PLACE_ORDER_CODES.UNDEFINED];
  }
  if (error instanceof GraphQLQueryError) return graphqlError(error.errors);
  if (error instanceof GatewayError) {
    return GATEWAY_CODES[error.gatewayCode]
      || ['upstream_http_error', 'the upstream service returned an error response'];
  }
  if (error?.name === 'AbortError') return ['aborted', 'the tool call was cancelled'];
  if (error instanceof TypeError) {
    // fetch() rejects with TypeError on network failures.
    return ['upstream_unavailable', 'the upstream service could not be reached'];
  }
  return ['internal_error', 'an unexpected error occurred'];
}

/**
 * Build the `{error, message}` part of a tool error response.
 * `action` is fixed text such as "Error adding to cart"; never caller input.
 */
export function toolError(error, action) {
  const [code, reason] = classify(error);
  const result = { error: code, message: `${action}: ${reason.replace(/\.$/, '')}.` };
  let upstream = null;
  if (error instanceof PlaceOrderError) {
    upstream = joinUpstreamMessages(error.messages);
  } else if (error instanceof GraphQLQueryError) {
    upstream = joinUpstreamMessages(
      error.errors
        .filter((e) => Object.hasOwn(GRAPHQL_CATEGORIES, graphqlCategory(e)))
        .map((e) => e.message),
    );
  }
  if (upstream) result.upstream_message = upstream;
  return result;
}
