/**
 * Pull a JSON value out of a model reply.
 *
 * Models are told to return bare JSON but often wrap it in a fenced block or
 * add a sentence around it. Strip the fences and try the whole text first, then
 * fall back to the outermost object or array. Throws a SyntaxError when there is
 * nothing usable, which the router treats as bad output and tries the next model.
 */
export const extractJson = (text) => {
  if (typeof text !== "string" || !text.trim()) {
    throw new SyntaxError("The model returned an empty response");
  }

  const cleaned = text.replace(/```json/gi, "").replace(/```/g, "").trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Not bare JSON; look for an embedded object or array below.
  }

  const start = cleaned.search(/[[{]/);

  if (start !== -1) {
    const closer = cleaned[start] === "{" ? "}" : "]";
    const end = cleaned.lastIndexOf(closer);

    if (end > start) return JSON.parse(cleaned.slice(start, end + 1));
  }

  throw new SyntaxError("No JSON found in the model response");
};
