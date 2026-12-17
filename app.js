import { appendExchange, buildChatRequest, formatTranscript } from "./chat-utils.js";
import { translations, directionFor, errorKeyForStatus } from "./i18n.js";
import { isDemoMode, demoExamples, demoReply } from "./demo.js";

const form = document.querySelector("#chat-form");
const questionInput = document.querySelector("#question");
const conversation = document.querySelector("#conversation");
const sendButton = document.querySelector("#send-button");
const clearButton = document.querySelector("#clear-button");
const exportButton = document.querySelector("#export-button");
const language = document.querySelector("#language");
const characterCount = document.querySelector("#char-count");
const statusMessage = document.querySelector("#status-message");
const demo = isDemoMode(window.location.search);
const modeLink = document.querySelector("#mode-link");
const examples = document.querySelector("#demo-examples");
const history = [];
const transcript = [];
let statusKey = demo ? "demoPrivacy" : "privacy";
let busy = false;

function t(key) { return translations[language.value][key]; }
function setStatus(key) {
  statusKey = key;
  statusMessage.textContent = t(key);
}
function applyLanguage() {
  document.documentElement.lang = language.value;
  document.documentElement.dir = directionFor(language.value);
  document.querySelectorAll("[data-copy]").forEach(el => { el.textContent = t(el.dataset.copy); });
  document.querySelectorAll("[data-label]").forEach(el => el.setAttribute("aria-label", t(el.dataset.label)));
  questionInput.placeholder = t("placeholder");
  sendButton.querySelector("span").textContent = t(busy ? "sending" : "send");
  modeLink.href = demo ? "/" : "/?demo=1";
  modeLink.textContent = t(demo ? "liveMode" : "tryDemo");
  examples.hidden = !demo;
  document.querySelector("#demo-notice").hidden = !demo;
  if (demo) {
    examples.replaceChildren(...demoExamples(language.value).map(prompt => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "example-button";
      button.textContent = prompt;
      button.disabled = busy;
      button.addEventListener("click", () => { questionInput.value = prompt; updateCount(); questionInput.focus(); });
      return button;
    }));
  }
  setStatus(statusKey);
}
function appendMessage(role, text, copyKey) {
  const message = document.createElement("div");
  message.className = `chat-message ${role}`;
  if (role === "assistant") {
    const avatar = document.createElement("span");
    avatar.className = "assistant-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "✦";
    message.append(avatar);
  }
  const content = document.createElement("div");
  content.className = "message-content";
  if (role === "assistant") {
    const label = document.createElement("p");
    label.className = "message-label";
    label.dataset.copy = "assistant";
    label.textContent = t("assistant");
    content.append(label);
  }
  const textElement = document.createElement("p");
  textElement.dir = "auto";
  if (copyKey) textElement.dataset.copy = copyKey;
  textElement.textContent = text;
  content.append(textElement);
  message.append(content);
  conversation.append(message);
  conversation.scrollTop = conversation.scrollHeight;
  return textElement;
}
function showWelcomeMessage() { const key = demo ? "demoWelcome" : "welcome"; appendMessage("assistant", t(key), key); }
function setBusy(value) {
  busy = value;
  sendButton.disabled = value;
  clearButton.disabled = value;
  questionInput.disabled = value;
  language.disabled = value;
  examples.querySelectorAll("button").forEach(button => { button.disabled = value; });
  exportButton.disabled = value || transcript.length === 0;
  sendButton.querySelector("span").textContent = t(value ? "sending" : "send");
  if (value) conversation.setAttribute("aria-busy", "true");
  else conversation.removeAttribute("aria-busy");
}
function updateCount() { characterCount.textContent = `${questionInput.value.length} / 4000`; }
async function sendMessage(message) {
  if (demo) return demoReply(message, language.value);
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildChatRequest(message, history)),
  });
  if (!response.ok) throw new Error(errorKeyForStatus(response.status));
  let data;
  try { data = await response.json(); } catch { throw new Error("unreadable"); }
  if (typeof data?.reply !== "string" || !data.reply.trim()) throw new Error("unreadable");
  return data.reply;
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (busy) return;
  const message = questionInput.value.trim();
  if (!message) { setStatus("empty"); questionInput.focus(); return; }
  setStatus("working");
  conversation.querySelectorAll(".chat-message.error").forEach(el => el.remove());
  const userText = appendMessage("user", message);
  const replyText = appendMessage("assistant", t("thinking"), "thinking");
  setBusy(true);
  try {
    const reply = await sendMessage(message);
    delete replyText.dataset.copy;
    replyText.textContent = reply;
    appendExchange(history, message, reply);
    transcript.push({ role: "user", content: message }, { role: "assistant", content: reply });
    setStatus(demo ? "demoPrivacy" : "privacy");
    questionInput.value = "";
    updateCount();
  } catch (error) {
    // Keep the original draft and avoid a duplicate user bubble on retry.
    userText.closest(".chat-message").remove();
    const key = error instanceof TypeError ? "network" : Object.hasOwn(translations.en, error.message) ? error.message : "unavailable";
    replyText.dataset.copy = key;
    replyText.textContent = t(key);
    replyText.closest(".chat-message").classList.add("error");
    setStatus("failed");
  } finally {
    setBusy(false);
    conversation.scrollTop = conversation.scrollHeight;
    questionInput.focus();
  }
});

questionInput.addEventListener("input", updateCount);
questionInput.addEventListener("keydown", event => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});
language.addEventListener("change", applyLanguage);
clearButton.addEventListener("click", () => {
  history.length = 0;
  transcript.length = 0;
  conversation.replaceChildren();
  showWelcomeMessage();
  questionInput.value = "";
  updateCount();
  setBusy(false);
  setStatus(demo ? "demoPrivacy" : "privacy");
  questionInput.focus();
});
exportButton.addEventListener("click", () => {
  const blob = new Blob([demo ? t("demoNotice") + "\n\n" : "", formatTranscript(transcript, translations[language.value])], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = demo ? "ai-smart-assistant-demo.txt" : "ai-smart-assistant-chat.txt";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus("exported");
});
conversation.replaceChildren();
showWelcomeMessage();
applyLanguage();
setBusy(false);
