import { getCookie } from '@dropins/tools/lib.js';
import { ToolRequestError } from './errors.js';

// The page's cart is the only cart the tools act on. Tools never take a
// cart_id or shopper token argument: the storefront session (cart cookie and
// the Authorization header on the Core GraphQL client) is the authority, so an
// agent cannot reach another shopper's cart.
const CART_COOKIE = 'DROPIN__CART__CART-ID';
const CART_SESSION_KEY = 'DROPINS_CART_ID';

const cartApi = () => import('@dropins/storefront-cart/api.js');

export const isSignedIn = () => !!getCookie('auth_dropin_user_token');

function readCartId() {
  return getCookie(CART_COOKIE) || sessionStorage.getItem(CART_SESSION_KEY) || null;
}

/** The current cart id, loading the customer's cart if needed. Null if none. */
export async function getCartId() {
  const cartId = readCartId();
  if (cartId || !isSignedIn()) return cartId;
  const { refreshCart } = await cartApi();
  const cart = await refreshCart();
  return cart?.id || null;
}

/** The current cart id; throws `no_cart` when the shopper has no cart yet. */
export async function requireCartId() {
  const cartId = await getCartId();
  if (!cartId) {
    throw new ToolRequestError('the shopper has no cart yet; add a product with add_to_cart first', 'no_cart');
  }
  return cartId;
}

/** The current cart id, creating a guest cart through the cart drop-in if needed. */
export async function ensureCartId() {
  const cartId = await getCartId();
  if (cartId) return cartId;
  const { createGuestCart } = await cartApi();
  const created = await createGuestCart();
  if (!created) throw new ToolRequestError('failed to create a new cart', 'upstream_error');
  return created;
}

/**
 * Re-fetch the cart through the cart drop-in so the mini-cart, cart page and
 * checkout (which listen to `cart/data`) show the agent's changes.
 */
export async function syncCartUi() {
  try {
    const { refreshCart } = await cartApi();
    await refreshCart();
  } catch (error) {
    console.warn('[webmcp] cart UI refresh failed', error);
  }
}

/**
 * Forget the cart after an order was placed (it is no longer active), so the
 * next add_to_cart starts a new one and the mini-cart empties.
 */
export async function resetCartSession() {
  try {
    const [{ resetCart }, { events }] = await Promise.all([
      cartApi(),
      import('@dropins/tools/event-bus.js'),
    ]);
    await resetCart();
    events.emit('cart/data', null);
  } catch (error) {
    console.warn('[webmcp] cart reset failed', error);
  }
}
