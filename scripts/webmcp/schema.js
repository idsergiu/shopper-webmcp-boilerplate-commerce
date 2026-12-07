import { ToolRequestError } from './errors.js';

/*
 * Validate tool input against the tool's own JSON Schema before it reaches
 * GraphQL. Browsers do not enforce `inputSchema`, so agents can send any
 * shape. Supports the subset the tools use: type, properties, required,
 * additionalProperties, items, minItems, enum, minimum, maximum,
 * exclusiveMinimum. Loose scalars are coerced (e.g. "2" -> 2 for a number,
 * 2 -> "2" for a string, a lone value -> [value] for an array); anything
 * else throws a ToolRequestError naming the field, so the agent can fix it.
 */

const fail = (path, expectation) => {
  throw new ToolRequestError(`${path || 'input'} ${expectation}`);
};

const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

function coerceType(value, type, path) {
  switch (type) {
    case 'string':
      if (typeof value === 'string') return value;
      if (typeof value === 'number' || typeof value === 'boolean') return String(value);
      return fail(path, 'must be a string');
    case 'number':
    case 'integer': {
      let number = value;
      if (typeof value === 'string' && value.trim() !== '') number = Number(value);
      if (typeof number !== 'number' || !Number.isFinite(number)) return fail(path, `must be a ${type}`);
      if (type === 'integer' && !Number.isInteger(number)) return fail(path, 'must be an integer');
      return number;
    }
    case 'boolean':
      if (typeof value === 'boolean') return value;
      if (value === 'true') return true;
      if (value === 'false') return false;
      return fail(path, 'must be a boolean');
    case 'array':
      return Array.isArray(value) ? value : [value];
    case 'object':
      return isPlainObject(value) ? value : fail(path, 'must be an object');
    default:
      return value;
  }
}

function checkBounds(value, schema, path) {
  if (typeof value !== 'number') return;
  if (schema.minimum != null && value < schema.minimum) fail(path, `must be at least ${schema.minimum}`);
  if (schema.maximum != null && value > schema.maximum) fail(path, `must be at most ${schema.maximum}`);
  if (schema.exclusiveMinimum != null && value <= schema.exclusiveMinimum) {
    fail(path, `must be greater than ${schema.exclusiveMinimum}`);
  }
}

function checkEnum(value, schema, path) {
  if (!schema.enum) return value;
  if (schema.enum.includes(value)) return value;
  // Enum strings are matched case-insensitively and returned in canonical form.
  const match = typeof value === 'string'
    && schema.enum.find((option) => typeof option === 'string' && option.toLowerCase() === value.toLowerCase());
  return match ?? fail(path, `must be one of: ${schema.enum.join(', ')}`);
}

export function validateInput(value, schema, path = '') {
  if (!schema) return value;
  const types = [].concat(schema.type ?? []);
  let result = value;
  if (types.length) {
    let lastError;
    const coerced = types.some((type) => {
      try {
        result = coerceType(value, type, path);
        return true;
      } catch (error) {
        lastError = error;
        return false;
      }
    });
    if (!coerced) throw lastError;
  }

  if (Array.isArray(result)) {
    if (schema.minItems != null && result.length < schema.minItems) {
      fail(path, `must have at least ${schema.minItems} item(s)`);
    }
    if (schema.items) result = result.map((item, i) => validateInput(item, schema.items, `${path}[${i}]`));
  } else if (isPlainObject(result) && (schema.properties || schema.required)) {
    const properties = schema.properties || {};
    const output = {};
    Object.entries(result).forEach(([key, item]) => {
      const itemPath = path ? `${path}.${key}` : key;
      if (item == null) return; // null means "not provided"
      if (Object.hasOwn(properties, key)) {
        output[key] = validateInput(item, properties[key], itemPath);
      } else if (schema.additionalProperties === false) {
        fail(itemPath, 'is not a supported field');
      } else {
        output[key] = item;
      }
    });
    (schema.required || []).forEach((key) => {
      if (!Object.hasOwn(output, key)) fail(path ? `${path}.${key}` : key, 'is required');
    });
    result = output;
  }

  checkBounds(result, schema, path);
  return checkEnum(result, schema, path);
}
