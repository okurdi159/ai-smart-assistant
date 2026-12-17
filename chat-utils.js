// Keep a complete tail of user/assistant exchanges within the API's limits.
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_HISTORY_MESSAGES = 10;
export const MAX_REQUEST_BYTES = 64 * 1024;
const encoder = new TextEncoder();

export function buildChatRequest(message, history) {
  const bounded = [];
  for (let i = Math.max(0, history.length - MAX_HISTORY_MESSAGES); i < history.length; i += 2) {
    const [user, assistant] = history.slice(i, i + 2);
    if (user?.role !== "user" || assistant?.role !== "assistant") continue;
    // Avoid splitting UTF-16 surrogate pairs when limiting a long model reply.
    const shorten = (content) => content.trim().slice(0, MAX_MESSAGE_LENGTH).replace(/[\uD800-\uDBFF]$/, "");
    bounded.push({ role: "user", content: shorten(user.content) }, { role: "assistant", content: shorten(assistant.content) });
  }
  while (bounded.length && encoder.encode(JSON.stringify({ message, history: bounded })).length > MAX_REQUEST_BYTES) {
    bounded.splice(0, 2);
  }
  return { message, history: bounded };
}

export function appendExchange(history, user, assistant) {
  history.push({ role: "user", content: user }, { role: "assistant", content: assistant });
  if (history.length > MAX_HISTORY_MESSAGES) history.splice(0, history.length - MAX_HISTORY_MESSAGES);
}

export function formatTranscript(messages, labels) {
  return messages.map(({role, content}) => `${labels[role]}:\n${content}`).join("\n\n");
}
