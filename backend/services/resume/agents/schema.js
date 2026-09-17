/**
 * Building blocks for the structured-output JSON schemas the resume agents
 * send. Strict mode needs every property listed as required and no extras.
 */

export const string = { type: "string" };

export const integer = { type: "integer" };

export const strings = { type: "array", items: string };

export const arrayOf = (items) => ({ type: "array", items });

export const oneOf = (values) => ({ type: "string", enum: [...values] });

export const object = (properties) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});
