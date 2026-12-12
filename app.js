const form = document.querySelector("#chat-form");
const questionInput = document.querySelector("#question");
const conversation = document.querySelector("#conversation");
const sendButton = document.querySelector("#send-button");
const clearButton = document.querySelector("#clear-button");
const characterCount = document.querySelector("#char-count");
const statusMessage = document.querySelector("#status-message");

const conversationHistory = [];
const MAX_CONTEXT_MESSAGES = 10;

function appendMessage(role, text) {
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
    label.textContent = "Assistant";
    content.append(label);
  }

  const textElement = document.createElement("p");
  textElement.textContent = text;
  content.append(textElement);
  message.append(content);
  conversation.append(message);
  conversation.scrollTop = conversation.scrollHeight;

  return textElement;
}

function showWelcomeMessage() {
  const welcome = document.createElement("div");
  welcome.className = "welcome-message";
  const avatar = document.createElement("span");
  avatar.className = "assistant-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = "✦";
  const content = document.createElement("div");
  content.className = "message-content";
  const label = document.createElement("p");
  label.className = "message-label";
  label.textContent = "Assistant";
  const greeting = document.createElement("p");
  greeting.textContent = "Hi there! I'm ready when you are. What can I help you with?";
  content.append(label, greeting);
  welcome.append(avatar, content);
  conversation.append(welcome);
}

async function sendMessage(message) {
  const context = conversationHistory.slice(-MAX_CONTEXT_MESSAGES);
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history: context }),
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The assistant returned an unreadable response. Please try again.");
  }

  if (!response.ok) {
    throw new Error(data.error || "The assistant could not answer right now. Please try again.");
  }

  if (typeof data.reply !== "string" || !data.reply.trim()) {
    throw new Error("The assistant returned an empty response. Please try again.");
  }

  return data.reply;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = questionInput.value.trim();

  if (!message || sendButton.disabled) {
    if (!message) {
      statusMessage.textContent = "Type a message before sending.";
      questionInput.focus();
    }
    return;
  }

  statusMessage.textContent = "The assistant is working on your message...";
  appendMessage("user", message);
  const responseText = appendMessage("assistant", "Thinking...");
  sendButton.disabled = true;
  clearButton.disabled = true;
  questionInput.disabled = true;
  sendButton.querySelector("span").textContent = "Sending...";
  conversation.setAttribute("aria-busy", "true");

  try {
    const reply = await sendMessage(message);
    responseText.textContent = reply;
    conversationHistory.push(
      { role: "user", content: message },
      { role: "assistant", content: reply },
    );
    statusMessage.textContent = "Your conversation stays in this tab and is not saved after you leave.";
    questionInput.value = "";
    characterCount.textContent = "0 / 4000";
  } catch (error) {
    responseText.textContent =
      error instanceof TypeError
        ? "Unable to connect to the assistant. Check your connection and try again."
        : error.message;
    responseText.parentElement.parentElement.classList.add("error");
    statusMessage.textContent = "Your message could not be completed. You can try again.";
  } finally {
    sendButton.disabled = false;
    clearButton.disabled = false;
    questionInput.disabled = false;
    sendButton.querySelector("span").textContent = "Send message";
    conversation.removeAttribute("aria-busy");
    questionInput.focus();
  }
});

questionInput.addEventListener("input", () => {
  characterCount.textContent = `${questionInput.value.length} / 4000`;
});

questionInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    form.requestSubmit();
  }
});

clearButton.addEventListener("click", () => {
  conversationHistory.length = 0;
  conversation.replaceChildren();
  showWelcomeMessage();
  questionInput.value = "";
  characterCount.textContent = "0 / 4000";
  statusMessage.textContent = "Your conversation stays in this tab and is not saved after you leave.";
  questionInput.focus();
});
