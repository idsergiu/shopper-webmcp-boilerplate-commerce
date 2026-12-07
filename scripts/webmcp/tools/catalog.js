import { executeGraphql } from '../graphql.js';
import {
  ATTRIBUTES_SCHEMA, CONTEXT_SCHEMA, FILTER_SCHEMA, READ_ONLY, SORT_SCHEMA,
  defineTool, filterAttributes,
} from '../tool.js';
import { buildSearchContext, normalizeFilter, normalizeSort } from '../search-input.js';

export const CAPABILITY_NO_MERCHANDISING_FACETS = 'no_merchandising_facets';
export const CAPABILITY_NO_FILTERABLE_ATTRIBUTES = 'no_filterable_attributes';
const HINT_NO_MERCHANDISING_FACETS = 'Store has products but no published Live Search facets. '
  + 'Skip facet-driven discovery; use product_search with phrase or known filters.';
const HINT_NO_FILTERABLE_ATTRIBUTES = 'Store has no attributes marked filterable in Live Search. '
  + 'Skip facet/attribute discovery; use product_search with phrase queries.';

const SETUP_ERRORS = 'On failure, returns {error, message}. missing_api_key / invalid_api_key and '
  + 'tenant_not_found mean the storefront\'s Commerce configuration is wrong; retrying will not help.';
const SEARCH_SETUP_ERRORS = `${SETUP_ERRORS} no_search_index means Live Search is not set up for `
  + 'this store, so search tools will not work.';

/** Live Search product search, shaped like the shopper MCP server's product_search. */
async function productSearch({
  phrase, current_page: currentPage, page_size: pageSize, filter, sort, context, attributes,
  includeFacets = false, signal,
}) {
  const variables = { phrase: phrase || '', context: buildSearchContext(context) };
  if (currentPage != null) variables.current_page = currentPage;
  if (pageSize != null) variables.page_size = pageSize;
  const filters = normalizeFilter(filter);
  if (filters) variables.filter = filters;
  const sorts = normalizeSort(sort);
  if (sorts) variables.sort = sorts;

  const response = await executeGraphql(
    includeFacets ? 'productSearchWithFacets' : 'productSearch',
    variables,
    { signal },
  );
  const search = response.data?.productSearch;
  if (!search) {
    const empty = { message: `No search results for phrase: ${variables.phrase}`, products: [] };
    if (includeFacets) empty.facets = [];
    return empty;
  }

  const items = search.items || [];
  items.forEach(({ productView }) => {
    if (!productView) return;
    if (attributes?.length) filterAttributes(productView, attributes);
    else delete productView.attributes;
  });

  const totalCount = search.total_count || 0;
  const result = {
    message: `Found ${totalCount} product(s) for phrase: ${variables.phrase}`,
    total_count: totalCount,
    page_info: search.page_info ?? null,
    items,
    suggestions: search.suggestions ?? null,
    related_terms: search.related_terms ?? null,
  };
  if (includeFacets) result.facets = (search.facets || []).filter((facet) => facet.buckets?.length);
  return result;
}

async function productsData(skus, attributes, includeAll, signal) {
  const response = await executeGraphql(
    'productData',
    { skus, attributeRoles: includeAll ? [] : ['visible_in_pdp'] },
    { signal },
  );
  const products = response.data?.products || [];
  products.forEach((product) => filterAttributes(product, attributes));
  return products;
}

/** Variants of a configurable product, shaped like the server's product_variants. */
async function getProductVariants({
  sku, optionIds, pageSize, cursor, signal,
}) {
  const variables = { sku };
  if (optionIds != null) variables.optionIds = optionIds;
  if (pageSize != null) variables.pageSize = pageSize;
  if (cursor != null) variables.cursor = cursor;
  const response = await executeGraphql(
    'productVariants',
    variables,
    { signal },
  );
  const result = response.data?.variants;
  if (!result) return { message: `No variants data for SKU: ${sku}`, variants: [] };
  const variants = result.variants || [];
  return {
    message: `Found ${variants.length} variant(s) for SKU: ${sku}`,
    variants,
    cursor: result.cursor ?? null,
  };
}

async function facetsSearch(phrase, filter, signal) {
  const variables = { phrase: phrase || '' };
  const filters = normalizeFilter(filter);
  if (filters?.length) variables.filter = filters;
  const response = await executeGraphql('facetsSearch', variables, { signal });
  const search = response.data?.productSearch;
  if (!search) return { message: 'No facets available', total_count: 0, facets: [] };

  const totalCount = search.total_count || 0;
  const facets = search.facets || [];
  const result = {
    message: `Found ${totalCount} product(s) with ${facets.length} facet(s)`,
    total_count: totalCount,
    facets,
  };
  if (totalCount > 0 && !facets.length) {
    result.capability = CAPABILITY_NO_MERCHANDISING_FACETS;
    result.hint = HINT_NO_MERCHANDISING_FACETS;
  }
  return result;
}

const PRODUCT_FIELDS_DOC = `  - sku, name, description, shortDescription, url, urlKey
  - inStock, lowStock, addToCartAllowed
  - images: [{url, label, roles}], videos: [{url, title}]
  - price (simple products): {final/regular: {amount: {value, currency}}}
  - priceRange (configurable): {minimum/maximum: {final/regular: {amount: {value, currency}}}}
  - options (configurable): [{id, title, required, values: [{id, title, inStock}]}]
  - inputOptions: customization fields (text, file upload, etc.)
  - links: related/upsell/crosssell product references
  - attributes: custom attributes with the "visible_in_pdp" role by default; the full set when include_all_attributes is true. Further narrowed by the \`attributes\` name filter when provided.`;

const ATTRIBUTE_FILTER_DOC = 'Optional list of attribute names to include (e.g. ["color", "size", "brand"]). '
  + 'When omitted, every attribute returned is kept.';
const INCLUDE_ALL_DOC = 'Set true only when you need attributes that are not visible on the product page '
  + '(e.g. internal codes). The default fetches only attributes with the "visible_in_pdp" role.';

export const catalogTools = [
  defineTool({
    name: 'product_search',
    title: 'Search products',
    description: `Search this store's products via Adobe Live Search.

Prefer filter over phrase for structured queries; phrase uses fuzzy matching and skews facet counts. Discovery flow: call search_categories(phrase) first when the intent may span multiple categories, then product_facets(filter=[{"attribute": "categories", "eq": "<path>"}]) per selected category to see filterable attributes and values. Use searchable_attributes only as a fallback. Use products_data with result SKUs for full product details.

Returns:
- message, total_count, page_info {current_page, page_size, total_pages}
- items: [{productView: {sku, name, price/priceRange, images, inStock, url, description, shortDescription, attributes}, highlights, applied_query_rule}]
- suggestions, related_terms
When nothing matches, returns {message, products: []}.
${SEARCH_SETUP_ERRORS} Error responses also carry \`phrase\`.`,
    inputSchema: {
      type: 'object',
      properties: {
        phrase: { type: 'string', description: 'Optional search keywords (e.g. "running shoes"). Omit for filter-only searches.' },
        current_page: { type: 'integer', minimum: 1, description: 'Page number starting at 1 (default 1).' },
        page_size: { type: 'integer', minimum: 1, description: 'Results per page (default 20).' },
        filter: FILTER_SCHEMA,
        sort: SORT_SCHEMA,
        context: CONTEXT_SCHEMA,
        attributes: { ...ATTRIBUTES_SCHEMA, description: 'Custom attribute names to include in each productView (e.g. ["color", "size"]). When omitted, no custom attributes are returned.' },
      },
    },
    annotations: READ_ONLY,
    errorAction: 'Error searching products',
    errorExtra: ({ phrase }) => ({ phrase: phrase || '' }),
    run: (args, { signal }) => productSearch({ ...args, signal }),
  }),

  defineTool({
    name: 'product_data',
    title: 'Get product details',
    description: `Get full product details by SKU from Adobe Catalog Service.

Returns data not available in product_search results: full description, all images/videos, complete pricing, stock status, customization options, related product links and, for configurable products, all variant option definitions with swatches.

Returns {message, products: [product]} where product has:
${PRODUCT_FIELDS_DOC}

Use product_search first to obtain the exact SKU if you don't already have it. ${SETUP_ERRORS}`,
    inputSchema: {
      type: 'object',
      properties: {
        sku: { type: 'string', description: 'The exact product SKU (case-sensitive).' },
        attributes: { ...ATTRIBUTES_SCHEMA, description: ATTRIBUTE_FILTER_DOC },
        include_all_attributes: { type: 'boolean', default: false, description: INCLUDE_ALL_DOC },
      },
      required: ['sku'],
    },
    annotations: READ_ONLY,
    errorAction: 'Error fetching product data',
    run: async ({ sku, attributes, include_all_attributes: includeAll }, { signal }) => {
      const products = await productsData([sku], attributes, includeAll, signal);
      if (!products.length) return { message: `No products found for SKU: ${sku}`, products: [] };
      return { message: `Found ${products.length} product(s) for SKU: ${sku}`, products };
    },
  }),

  defineTool({
    name: 'products_data',
    title: 'Get details for several products',
    description: `Get full product details for a list of SKUs in one call.

Returns {message, products} with one product object per found SKU, each with:
${PRODUCT_FIELDS_DOC}

SKUs that do not exist are absent from the products array. ${SETUP_ERRORS}`,
    inputSchema: {
      type: 'object',
      properties: {
        skus: {
          type: 'array', items: { type: 'string' }, minItems: 1, description: 'Exact product SKUs (case-sensitive).',
        },
        attributes: { ...ATTRIBUTES_SCHEMA, description: ATTRIBUTE_FILTER_DOC },
        include_all_attributes: { type: 'boolean', default: false, description: INCLUDE_ALL_DOC },
      },
      required: ['skus'],
    },
    annotations: READ_ONLY,
    errorAction: 'Error fetching products data',
    run: async ({ skus, attributes, include_all_attributes: includeAll }, { signal }) => {
      const products = await productsData(skus || [], attributes, includeAll, signal);
      const label = (skus || []).join(', ');
      if (!products.length) return { message: `No products found for SKUs: ${label}`, products: [] };
      return { message: `Found ${products.length} product(s) for SKUs: ${label}`, products };
    },
  }),

  defineTool({
    name: 'categories_data',
    title: 'Browse categories',
    description: `Get a category and up to three levels of its descendants by ID.

Use the default category_id "1" (the catalog root) to walk the whole catalog; re-invoke with a deeper node to go beyond three levels. Returns {message, categories}. ${SETUP_ERRORS}`,
    inputSchema: {
      type: 'object',
      properties: {
        category_id: { type: 'string', default: '1', description: 'Category ID. Defaults to "1", the catalog root.' },
      },
    },
    annotations: READ_ONLY,
    errorAction: 'Error fetching categories',
    run: async ({ category_id: categoryId = '1' }, { signal }) => {
      const ids = [String(categoryId || '1')];
      const response = await executeGraphql('categoryData', { ids }, { signal });
      const categories = response.data?.categories || [];
      if (!categories.length) return { message: `No categories found for IDs: ${ids}`, categories: [] };
      return { message: `Found ${categories.length} categories for IDs: ${ids}`, categories };
    },
  }),

  defineTool({
    name: 'product_variants',
    title: 'Get product variants',
    description: `Get the variants of a configurable product by SKU.

Returns {message, variants, cursor}: each variant has its option selections and the simple product's pricing, images, attributes and stock status. Supports filtering by option IDs and cursor pagination. ${SETUP_ERRORS}`,
    inputSchema: {
      type: 'object',
      properties: {
        sku: { type: 'string', description: 'Exact SKU of the configurable product.' },
        option_ids: { type: 'array', items: { type: 'string' }, description: 'Option value IDs to filter variants by.' },
        page_size: { type: 'integer', minimum: 1, description: 'Variants per page.' },
        cursor: { type: 'string', description: 'Pagination cursor from a previous response.' },
      },
      required: ['sku'],
    },
    annotations: READ_ONLY,
    errorAction: 'Error fetching product variants',
    run: ({
      sku, option_ids: optionIds, page_size: pageSize, cursor,
    }, { signal }) => getProductVariants({
      sku, optionIds, pageSize, cursor, signal,
    }),
  }),

  defineTool({
    name: 'product_recommendations',
    title: 'Get product recommendations',
    description: `Get Adobe Commerce product recommendations for a product SKU.

Returns {message, totalResults, results}: recommendation units (e.g. "Customers who viewed this also viewed") with recommended products and pricing. ${SETUP_ERRORS}`,
    inputSchema: {
      type: 'object',
      properties: {
        current_sku: { type: 'string', description: 'SKU of the product to get recommendations for.' },
        page_type: {
          type: 'string',
          enum: ['Product', 'Category', 'Cart', 'Checkout', 'CMS', 'PageBuilder'],
          default: 'Product',
          description: 'Page context for recommendations.',
        },
      },
      required: ['current_sku'],
    },
    annotations: READ_ONLY,
    errorAction: 'Error fetching recommendations',
    run: async ({ current_sku: currentSku, page_type: pageType }, { signal }) => {
      const response = await executeGraphql(
        'productRecommendations',
        { currentSku, pageType: pageType || 'Product' },
        { signal },
      );
      const recs = response.data?.recommendations;
      if (!recs) {
        return { message: `No recommendations found for SKU: ${currentSku}`, totalResults: 0, results: [] };
      }
      return {
        message: `Found ${recs.totalResults || 0} recommendation unit(s) for SKU: ${currentSku}`,
        totalResults: recs.totalResults || 0,
        results: recs.results || [],
      };
    },
  }),

  defineTool({
    name: 'searchable_attributes',
    title: 'List searchable attributes',
    description: `List attribute codes usable in product_search filter/sort (without values).

product_facets returns the same codes plus values and counts; use this only as a fallback to validate an attribute code.

Returns:
- attributes: [{attribute, label, numeric}]; numeric true means range filter, false means eq/in
- capability (optional): "no_filterable_attributes" when the store has no attributes marked filterable. When present, skip facet/attribute discovery and use phrase-based product_search.
- hint (optional): guidance for the capability.
${SEARCH_SETUP_ERRORS}`,
    annotations: READ_ONLY,
    errorAction: 'Error fetching searchable attributes',
    run: async (_args, { signal }) => {
      const response = await executeGraphql('attributeMetadata', {}, { signal });
      const filterable = response.data?.attributeMetadata?.filterableInSearch || [];
      const result = {
        message: filterable.length
          ? `Found ${filterable.length} filterable search attribute(s)`
          : 'No attribute metadata available',
        attributes: filterable,
      };
      if (!filterable.length) {
        result.capability = CAPABILITY_NO_FILTERABLE_ATTRIBUTES;
        result.hint = HINT_NO_FILTERABLE_ATTRIBUTES;
      }
      return result;
    },
  }),

  defineTool({
    name: 'product_facets',
    title: 'List product facets',
    description: `List filterable attributes with values and product counts for a scoped context (no product items).

Use it to see what can be filtered and how (eq/in vs range) before product_search; use returned bucket ids/values directly as filter values. To scope to a category pass filter=[{"attribute": "categories", "eq": "<path>"}] (the category path, not its numeric id). With no filter, returns facets for the whole catalog. For phrase-based category discovery use search_categories.

Returns:
- total_count: products matching the context
- facets: [{attribute, title, type, buckets}]
  - ScalarBucket {title, count, id}: use id in eq/in filters
  - RangeBucket {title, count, from, to}: use from/to in range filters
  - CategoryView {title, count, id, path}: category facets
  - StatsBucket {min, max}: numeric bounds
- capability (optional): "no_merchandising_facets" when products exist but the store publishes no facets; skip facet-driven discovery.
- hint (optional): guidance for the capability.
${SEARCH_SETUP_ERRORS}`,
    inputSchema: { type: 'object', properties: { filter: FILTER_SCHEMA } },
    annotations: READ_ONLY,
    errorAction: 'Error fetching product facets',
    run: ({ filter }, { signal }) => facetsSearch(null, filter, signal),
  }),

  defineTool({
    name: 'search_categories',
    title: 'Find categories for a phrase',
    description: `Find candidate categories matching a search phrase.

First step of a discovery flow. Returns the same shape as product_facets; categories are in the facet where attribute == "categories" (CategoryView buckets with {id, path, count, title}). Follow up with product_facets(filter=[{"attribute": "categories", "eq": "<path>"}]). May include capability "no_merchandising_facets"; then fall back to phrase-based product_search.
${SEARCH_SETUP_ERRORS}`,
    inputSchema: {
      type: 'object',
      properties: { phrase: { type: 'string', description: 'Search keywords.' } },
      required: ['phrase'],
    },
    annotations: READ_ONLY,
    errorAction: 'Error searching categories',
    run: ({ phrase }, { signal }) => facetsSearch(phrase, null, signal),
  }),
];
