import { CORE_FETCH_GRAPHQL, CS_FETCH_GRAPHQL } from '../commerce.js';
import { QUERIES } from './queries.js';
import { GatewayError, GraphQLQueryError, ToolRequestError } from './errors.js';

// Queries served by Catalog Service / Live Search. Everything else (cart,
// checkout, payments, orders, native product miles) goes to Commerce Core,
// whose client already carries the signed-in shopper's Authorization header.
const CATALOG_QUERIES = new Set([
  'productSearch',
  'productSearchWithFacets',
  'productData',
  'categoryData',
  'productVariants',
  'productVariantsSummary',
  'productRecommendations',
  'facetsSearch',
  'attributeMetadata',
]);

/**
 * Run a named query from the registry with the storefront's preconfigured
 * GraphQL clients (endpoint, store headers, customer group, shopper token).
 *
 * Returns the full `{data}` response. Throws GraphQLQueryError on any GraphQL
 * error and GatewayError on a non-GraphQL body (e.g. an API gateway 403).
 */
export async function executeGraphql(queryName, variables = {}, { signal } = {}) {
  const query = QUERIES[queryName];
  if (!query) throw new ToolRequestError('unknown query', 'internal_error');
  const client = CATALOG_QUERIES.has(queryName) ? CS_FETCH_GRAPHQL : CORE_FETCH_GRAPHQL;

  const response = await client.fetchGraphQl(query, { method: 'POST', variables, signal });

  if (!response || typeof response !== 'object') throw new GatewayError(null);
  if (Number.isInteger(response.error_code)) throw new GatewayError(response.error_code);
  if (Array.isArray(response.errors) && response.errors.length) {
    console.debug(`[webmcp] ${queryName} GraphQL errors`, response.errors);
    throw new GraphQLQueryError(response.errors);
  }
  if (!('data' in response)) throw new GatewayError(null);
  return response;
}

export default executeGraphql;
