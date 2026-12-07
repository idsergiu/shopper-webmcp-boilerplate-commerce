import { getConfigValue } from '@dropins/tools/lib/aem/configs.js';
import { catalogTools } from './tools/catalog.js';
import { cartTools } from './tools/cart.js';
import { checkoutTools } from './tools/checkout.js';
import { paymentTools } from './tools/payments.js';
import { orderTools } from './tools/orders.js';
import { milesTools } from './tools/miles.js';

let controller = null;

const isOn = (value) => value === true || value === 'true';
const isOff = (value) => value === false || value === 'false';

function readConfig(key) {
  try {
    return getConfigValue(key);
  } catch {
    return undefined;
  }
}

/**
 * The WebMCP entry point: `document.modelContext` (spec) or
 * `navigator.modelContext` (older Chrome, MCP-B).
 */
export const getModelContext = () => document.modelContext || navigator.modelContext || null;

/** Every tool this storefront exposes, honouring the config flags. */
export function getCommerceTools() {
  const tools = [...catalogTools, ...cartTools, ...checkoutTools, ...paymentTools, ...orderTools];
  if (isOn(readConfig('commerce-webmcp-miles-enabled'))) tools.push(...milesTools);
  return tools;
}

/** Remove every tool registered by registerCommerceTools(). */
export function unregisterCommerceTools() {
  if (!controller) return;
  const modelContext = getModelContext();
  controller.abort();
  controller = null;
  // Implementations without signal support (older Chrome, MCP-B) unregister by name.
  if (typeof modelContext?.unregisterTool === 'function') {
    getCommerceTools().forEach(({ name }) => {
      try {
        modelContext.unregisterTool(name);
      } catch {
        // Already gone.
      }
    });
  }
}

/**
 * Register the shopper tools with the browser's WebMCP model context. No-op
 * when the browser has no WebMCP support or `commerce-webmcp-enabled` is false.
 * Returns the names of the tools that were registered.
 */
export async function registerCommerceTools() {
  const modelContext = getModelContext();
  if (!modelContext?.registerTool || isOff(readConfig('commerce-webmcp-enabled'))) return [];

  unregisterCommerceTools();
  controller = new AbortController();
  const { signal } = controller;

  const results = await Promise.allSettled(getCommerceTools().map(async (tool) => {
    await modelContext.registerTool(tool, { signal });
    return tool.name;
  }));
  const registered = [];
  results.forEach((outcome) => {
    if (outcome.status === 'fulfilled') registered.push(outcome.value);
    else console.warn('[webmcp] tool registration failed', outcome.reason);
  });
  console.info(`[webmcp] registered ${registered.length} commerce tool(s)`);
  return registered;
}
