/**
 * One message shape for every provider.
 *
 * Agents pass a plain prompt string, LangChain message objects or
 * `[role, content]` tuples. The router normalises all of them to
 * `{ role: "system" | "user" | "assistant", content }` so each provider adapter
 * only has to translate a single shape. No LangChain import: `backend/shared`
 * cannot resolve service dependencies, so messages are duck-typed.
 */

const ROLES = {
  system: "system",
  developer: "system",
  human: "user",
  user: "user",
  ai: "assistant",
  assistant: "assistant",
  model: "assistant",
};

const LANGCHAIN_ROLES = { system: "system", user: "human", assistant: "ai" };

/** Flatten string, content-block array or empty content into plain text. */
export const contentToText = (content) => {
  if (typeof content === "string") return content;

  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
      .join("");
  }

  return content == null ? "" : String(content);
};

const normaliseRole = (role) => {
  const normalised = ROLES[String(role ?? "").toLowerCase()];

  if (!normalised) throw new TypeError(`Unsupported message role: ${role}`);

  return normalised;
};

const roleOf = (message) => {
  if (typeof message.getType === "function") return message.getType();
  if (typeof message._getType === "function") return message._getType();
  return message.role ?? message.type;
};

const toMessage = (item) => {
  if (typeof item === "string") return { role: "user", content: item };

  if (Array.isArray(item)) {
    return { role: normaliseRole(item[0]), content: contentToText(item[1]) };
  }

  if (item && typeof item === "object") {
    return { role: normaliseRole(roleOf(item)), content: contentToText(item.content) };
  }

  throw new TypeError("Unsupported LLM message");
};

export const toChatMessages = (input) => {
  if (typeof input === "string") return [{ role: "user", content: input }];

  if (!Array.isArray(input)) {
    throw new TypeError("LLM input must be a string or an array of messages");
  }

  return input.map(toMessage);
};

/** Back to LangChain's tuple form, which every LangChain chat model accepts. */
export const toLangChainTuples = (messages) =>
  messages.map(({ role, content }) => [LANGCHAIN_ROLES[role], content]);

/**
 * The JSON Schema written into the system prompt, for a JSON-mode call whose
 * model refused the schema as a request setting. JSON mode enforces no shape,
 * so without this the model would have to guess every property name.
 */
export const withSchemaInstructions = (messages, schema) => {
  const instructions =
    "Reply with one JSON object that follows this JSON Schema. Use exactly these property names, " +
    `include every required property and add no others:\n${JSON.stringify(schema.schema)}`;

  const [first, ...rest] = messages;

  return first?.role === "system"
    ? [{ ...first, content: `${first.content}\n\n${instructions}` }, ...rest]
    : [{ role: "system", content: instructions }, ...messages];
};
