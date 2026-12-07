# WebMCP shopper tools

Exposes the storefront's shopping capabilities to in-browser AI agents through
[WebMCP](https://webmachinelearning.github.io/webmcp/) (`document.modelContext`,
or `navigator.modelContext` in older Chrome builds and the MCP-B polyfill).

The tools mirror the shopper MCP server (`commerce-merchandising-mcp-server`):
same names, arguments, response shapes, capability markers and error codes,
so agents can use either surface. Nothing here calls that server; every tool
talks to Commerce through the storefront's own GraphQL clients.

## Tools

| Group | Tools |
| --- | --- |
| Catalog (`tools/catalog.js`) | `product_search`, `product_data`, `products_data`, `categories_data`, `product_variants`, `product_recommendations`, `searchable_attributes`, `product_facets`, `search_categories` |
| Cart (`tools/cart.js`) | `add_to_cart`, `get_cart`, `remove_from_cart`, `update_cart_items` |
| Checkout (`tools/checkout.js`) | `set_guest_email`, `set_shipping_address`, `get_available_shipping_methods`, `set_shipping_method`, `set_billing_address`, `get_available_payment_methods`, `set_payment_method`, `place_order` |
| Payments (`tools/payments.js`) | `get_payment_configuration`, `create_payment_order`, `get_payment_order` |
| Orders (`tools/orders.js`) | `guest_order`, `guest_order_by_token`, `customer_orders` |

## How it differs from the MCP server

- **The page session is the authority.** There are no `cart_id` or
  `auth_token` arguments and no tenant headers. Catalog calls use
  `CS_FETCH_GRAPHQL`; cart, checkout and order calls use
  `CORE_FETCH_GRAPHQL`, which already carries the signed-in shopper's token.
- **The cart is the drop-in's cart.** The cart id comes from the cart drop-in
  (`cart-session.js`). `add_to_cart` creates a guest cart when needed. Mutating
  tools call `refreshCart()`, so the mini-cart, cart page and checkout update.
  `place_order` resets the cart.
- **Errors:** tools never return upstream text, the same as on the server
  (`errors.js` ports `tool_errors.py`). Extra codes:
  - `no_cart`: the shopper has no cart yet.
  - `sign_in_required`: `customer_orders` was called by a signed-out shopper.
  - `aborted`: the agent cancelled the call.
  - `upstream_unavailable`: a network failure.
- **Input is validated in the page.** Browsers don't enforce `inputSchema`,
  so `defineTool` checks every call against it (`schema.js`). Loose scalars
  are coerced (`"2"` to `2`, a single value to `[value]`). Anything else
  returns `invalid_request` naming the field, e.g. `items[0].quantity must be
  a number`. Search always sends the storefront's customer group; agents
  can't set it (`search-input.js`).
- **Annotations:** read tools set `readOnlyHint`. `place_order` and
  `create_payment_order` set `consequentialHint`, so the browser can ask the
  shopper to confirm.

## Configuration

Set these in the storefront config (`getConfigValue`):

| Key | Default | Effect |
| --- | --- | --- |
| `commerce-webmcp-enabled` | on | Set to `false` to register no tools |

Registration happens in `loadCommerceLazy()` (`scripts/commerce.js`), and only
when the browser exposes a model context. Other browsers never download this
module.

## Testing

1. Use Chrome 146 or later with `chrome://flags/#enable-webmcp-testing` enabled.
2. Install the **Model Context Tool Inspector** extension, or open the
   DevTools WebMCP panel. Load a storefront page, list the tools and call
   them with JSON input.
3. In other browsers, load the MCP-B polyfill/extension, which provides
   `navigator.modelContext`.
4. From the console, run
   `(await import('/scripts/webmcp/index.js')).getCommerceTools()` to inspect
   the definitions, and call `tool.execute({...})` directly.

## Queries

`queries.js` is generated from the server's `src/mcp_server/queries.py`,
excluding `obtainOAuth2AccessToken`, the KrisShop miles queries and
`productVariantsSummary`. Regenerate it instead of editing it by hand when
the server queries change.
