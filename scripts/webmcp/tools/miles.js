import { executeGraphql } from '../graphql.js';
import { toolErrorMessage } from '../errors.js';
import {
  ATTRIBUTES_SCHEMA, CONTEXT_SCHEMA, FILTER_SCHEMA, READ_ONLY, SORT_SCHEMA, defineTool,
} from '../tool.js';
import { getProductVariants, productSearch } from './catalog.js';

// KrisShop (PaaS) only: miles come from native Magento attributes, so these
// tools are registered only when `commerce-webmcp-miles-enabled` is set.

export const CAPABILITY_NO_MILES_DATA = 'no_miles_data';
const HINT_NO_MILES_DATA = 'Product/tenant exposes no miles attributes. Miles pricing is only available for KrisShop in PaaS.';

const SEARCH_WITH_MILES_MAX_PAGE_SIZE = 10;
const SEARCH_WITH_MILES_MAX_VARIANTS_PAGE_SIZE = 10;

const money = (price) => (price ? { value: price.value, currency: price.currency } : null);

/** `[miles_by_segment, price_by_segment]` from a Magento product item. */
function parseMilesItem(item) {
  const custom = item.custom_attributes || {};
  const traveller = custom.miles_point_excl_tax;
  const nonTraveller = custom.miles_point_incl_tax;
  const milesBySegment = traveller != null || nonTraveller != null
    ? { traveller: traveller ?? null, non_traveller: nonTraveller ?? null }
    : null;
  const minimum = item.price_range?.minimum_price || {};
  const travellerPrice = money(minimum.final_price_excluding_tax);
  const nonTravellerPrice = money(minimum.final_price_including_tax);
  const priceBySegment = travellerPrice || nonTravellerPrice
    ? { traveller: travellerPrice, non_traveller: nonTravellerPrice }
    : null;
  return [milesBySegment, priceBySegment];
}

/**
 * Miles for many SKUs in one call. Configurable variants come back nested
 * under their parent SKU and are added to the map by their own SKU.
 */
async function getProductsMiles(skus, signal) {
  const unique = [...new Set(skus)];
  if (!unique.length) return new Map();
  const response = await executeGraphql(
    'productsMiles',
    { skus: unique, pageSize: unique.length },
    { signal },
  );
  const items = response.data?.products?.items || [];
  const result = new Map();
  const add = (product) => {
    // A SKU returned top-level wins over the same SKU nested as a variant.
    if (!product?.sku || result.has(product.sku)) return;
    const [milesBySegment, priceBySegment] = parseMilesItem(product);
    result.set(product.sku, { miles_by_segment: milesBySegment, price_by_segment: priceBySegment });
  };
  items.forEach(add);
  items.forEach((item) => (item.variants || []).forEach((variant) => add(variant?.product)));
  return result;
}

/** Trim each variant's attributes to the parent's option attributes. */
function keepOptionAttributes(item) {
  const optionIds = new Set((item.productView?.options || []).map((o) => o?.id).filter(Boolean));
  if (!optionIds.size) return;
  (item.variants || []).forEach(({ product }) => {
    if (Array.isArray(product?.attributes)) {
      product.attributes = product.attributes.filter((attr) => optionIds.has(attr.name));
    }
  });
}

const clamp = (value, min, max, fallback) => Math.max(min, Math.min(value || fallback, max));

const SEGMENT_NOTE = 'KrisShop miles depend on the shopper segment: Travellers (flight booking) pay tax-free prices, Non-Travellers pay tax-included prices. Quote the value matching the shopper\'s segment, or both when the segment is unknown.';

export const milesTools = [
  defineTool({
    name: 'product_miles',
    title: 'Get product miles',
    description: `Get a product's KrisShop loyalty miles price by SKU, per shopper segment. ${SEGMENT_NOTE}

Returns:
- message, sku
- miles_by_segment: {traveller, non_traveller} miles, or null when unavailable
- price_by_segment: {traveller, non_traveller}, each the final price {value, currency} the miles were computed from (traveller excludes tax, non_traveller includes it), or null
- miles, price: DEPRECATED; always equal the traveller values. Do not quote them to a shopper of unknown segment.
- capability (optional): "no_miles_data" when the product/store exposes no miles; skip miles flows.
- hint (optional): guidance for the capability.`,
    inputSchema: {
      type: 'object',
      properties: { sku: { type: 'string', description: 'The product SKU to look up.' } },
      required: ['sku'],
    },
    annotations: READ_ONLY,
    errorAction: 'Error fetching product miles',
    errorExtra: ({ sku }) => ({ sku }),
    run: async ({ sku }, { signal }) => {
      const response = await executeGraphql('productMiles', { skus: [sku] }, { signal });
      const items = response.data?.products?.items || [];
      const [milesBySegment, priceBySegment] = items.length
        ? parseMilesItem(items[0])
        : [null, null];
      const result = {
        message: `Found miles for SKU: ${sku}`,
        sku,
        miles: milesBySegment?.traveller ?? null,
        price: priceBySegment?.traveller ?? null,
        miles_by_segment: milesBySegment,
        price_by_segment: priceBySegment,
      };
      if (!milesBySegment) {
        result.message = items.length ? `No miles data for SKU: ${sku}` : `No products found for SKU: ${sku}`;
        result.capability = CAPABILITY_NO_MILES_DATA;
        result.hint = HINT_NO_MILES_DATA;
      }
      return result;
    },
  }),

  defineTool({
    name: 'product_search_with_miles',
    title: 'Search products with miles',
    description: `Search products and return, in one call, their variants, KrisShop miles per shopper segment and facets. Combines product_search + product_variants + product_miles + product_facets; prefer it over chaining those tools when the shopper needs miles prices for search results. Simple products get miles directly; configurable products get their variants (up to variants_page_size), each with its own miles. ${SEGMENT_NOTE}

Returns the product_search response (message, total_count, page_info, items, suggestions, related_terms), with these extra fields:
- items[].miles_by_segment / items[].price_by_segment: simple products only, or null
- items[].variants: [{selections, product, miles_by_segment, price_by_segment}] (configurable products only); product attributes are limited to the parent's option attributes. Use product_data for full variant details.
- items[].variants_cursor: cursor for more variants via product_variants
- items[].variants_error: present only when fetching that item's variants failed
- miles_error: present only when a miles lookup failed; other results are still returned
- capability: "no_miles_data", present only when no result has miles and no lookup failed; skip miles flows
- hint: guidance (only with the capability)
- facets: when include_facets is true; same shape as product_facets.
On failure, returns {error, message, phrase}.`,
    inputSchema: {
      type: 'object',
      properties: {
        phrase: { type: 'string', description: 'Search keywords. Omit for filter-only searches.' },
        current_page: { type: 'integer', minimum: 1, description: 'Page number starting at 1 (default: 1).' },
        page_size: {
          type: 'integer', minimum: 1, maximum: SEARCH_WITH_MILES_MAX_PAGE_SIZE, description: 'Results per page (default and max: 10).',
        },
        filter: FILTER_SCHEMA,
        sort: SORT_SCHEMA,
        context: CONTEXT_SCHEMA,
        attributes: ATTRIBUTES_SCHEMA,
        variants_page_size: {
          type: 'integer', minimum: 1, maximum: SEARCH_WITH_MILES_MAX_VARIANTS_PAGE_SIZE, description: 'Max variants per configurable product (default and max: 10).',
        },
        include_facets: { type: 'boolean', default: true, description: 'Return facets for the results. Set false when no refinement is needed.' },
      },
    },
    annotations: READ_ONLY,
    errorAction: 'Error searching products with miles',
    errorExtra: ({ phrase }) => ({ phrase: phrase || '' }),
    run: async (input, { signal }) => {
      const variantsPageSize = Math.min(
        input.variants_page_size || SEARCH_WITH_MILES_MAX_VARIANTS_PAGE_SIZE,
        SEARCH_WITH_MILES_MAX_VARIANTS_PAGE_SIZE,
      );
      const result = await productSearch({
        ...input,
        page_size: clamp(
          input.page_size,
          1,
          SEARCH_WITH_MILES_MAX_PAGE_SIZE,
          SEARCH_WITH_MILES_MAX_PAGE_SIZE,
        ),
        includeFacets: input.include_facets !== false,
        signal,
      });
      const items = result.items || [];

      const simpleItems = [];
      const configurableItems = [];
      items.forEach((item) => {
        const view = item.productView;
        if (!view?.sku) return;
        // Only ComplexProductView selects these fields.
        if ('options' in view || 'priceRange' in view) configurableItems.push(item);
        else simpleItems.push(item);
      });

      // One batched miles call for all simple SKUs, one per configurable SKU
      // (its response carries all of its variants' miles).
      const simpleSkus = [...new Set(simpleItems.map((item) => item.productView.sku))];
      const configurableSkus = [...new Set(configurableItems.map((item) => item.productView.sku))]
        .filter((sku) => !simpleSkus.includes(sku));
      const milesBatches = [
        ...(simpleSkus.length ? [simpleSkus] : []),
        ...configurableSkus.map((sku) => [sku]),
      ];

      const [variantResults, milesResults] = await Promise.all([
        Promise.allSettled(configurableItems.map((item) => getProductVariants({
          sku: item.productView.sku, pageSize: variantsPageSize, summary: true, signal,
        }))),
        Promise.allSettled(milesBatches.map((batch) => getProductsMiles(batch, signal))),
      ]);

      configurableItems.forEach((item, index) => {
        const outcome = variantResults[index];
        if (outcome.status === 'rejected') {
          item.variants = [];
          item.variants_cursor = null;
          item.variants_error = toolErrorMessage(outcome.reason, 'Error fetching variants');
          return;
        }
        item.variants = outcome.value.variants || [];
        item.variants_cursor = outcome.value.cursor ?? null;
        keepOptionAttributes(item);
      });

      const milesErrors = [];
      const perBatch = [];
      milesResults.forEach((outcome, index) => {
        if (outcome.status === 'fulfilled') {
          perBatch.push([milesBatches[index], outcome.value]);
          return;
        }
        const message = toolErrorMessage(outcome.reason, 'Error fetching miles');
        if (!milesErrors.includes(message)) milesErrors.push(message);
      });
      if (milesErrors.length) result.miles_error = milesErrors.join('; ');

      // A SKU's own lookup wins over the same SKU nested in another parent's response.
      const miles = new Map();
      perBatch.forEach(([batch, batchMiles]) => batch.forEach((sku) => {
        if (batchMiles.has(sku)) miles.set(sku, batchMiles.get(sku));
      }));
      perBatch.forEach(([, batchMiles]) => batchMiles.forEach((entry, sku) => {
        if (!miles.has(sku)) miles.set(sku, entry);
      }));

      const targets = [
        ...simpleItems.map((item) => [item, item.productView.sku]),
        ...configurableItems.flatMap((item) => item.variants
          .filter((variant) => variant?.product?.sku)
          .map((variant) => [variant, variant.product.sku])),
      ];
      targets.forEach(([target, sku]) => {
        const entry = miles.get(sku) || {};
        target.miles_by_segment = entry.miles_by_segment ?? null;
        target.price_by_segment = entry.price_by_segment ?? null;
      });

      const hasMiles = targets.some(([target]) => target.miles_by_segment);
      // A failed lookup leaves miles unknown, not absent.
      const milesUnknown = 'miles_error' in result
        || configurableItems.some((item) => 'variants_error' in item);
      if (items.length && !hasMiles && !milesUnknown) {
        result.capability = CAPABILITY_NO_MILES_DATA;
        result.hint = HINT_NO_MILES_DATA;
      }
      return result;
    },
  }),
];
