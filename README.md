# AI Smart Assistant

A lightweight, responsive, open-source AI chat interface for learning, coding, and everyday questions in English and Central Kurdish (Sorani). The browser talks to a same-origin serverless endpoint, which keeps the Gemini API key on the server.

## Features

- Responsive chat interface with keyboard support and accessible status updates.
- A local, deterministic demo with bilingual examples that needs no API key and makes no AI requests.
- English and Sorani interface with right-to-left layout, translated feedback and mixed-direction messages.
- Multi-turn context kept in memory in the current browser tab; it is not saved across reloads. Long conversations retain the latest complete exchanges within the request limits.
- Optional local plain-text download of successful exchanges.
- Server-side Gemini API integration with bounded conversation context and output size.
- Input validation, request timeouts, best-effort per-instance rate limiting, and generic provider errors.
- Content Security Policy and additional browser security headers for Vercel deployments.
- No runtime npm dependencies.

## Requirements

- Node.js 22.x.
- A Google Gemini API key from Google AI Studio.
- A Vercel project to deploy the serverless API and static frontend.

## Run locally

1. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` to your own key. Do not commit the key.
2. Run the Vercel development server with `npx vercel dev` (install the Vercel CLI or allow `npx` to download it).
3. Open the local URL printed by Vercel.

### Try without an API key

From the repository directory, run:

```sh
python3 -m http.server 8080
```

Visit `http://localhost:8080/?demo=1`. The demo supports English and Sorani and shows prepared examples, not generated AI responses. Demo inputs are never sent to the Gemini API. Live chat requires the Vercel serverless runtime and a configured API key.

## Deploy to Vercel

1. Import this GitHub repository into Vercel, or link it using the Vercel CLI.
2. In the Vercel project settings, add `GEMINI_API_KEY` for the environments you intend to use (Production, Preview, and/or Development). Keep it as a server-side environment variable; do not use a `NEXT_PUBLIC_` or `VITE_` prefix.
3. Deploy the project. Vercel serves the root `index.html` and exposes `api/chat.js` at `/api/chat`.
4. After changing environment variables, create a new deployment for the changes to take effect.

No separate build command or output directory is required.

## Configuration and limits

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes for chat | Server-side Google Gemini API key. |

The API accepts a message up to 4,000 characters, up to five prior exchanges, and a 64 KiB request body. It times out provider requests after 15 seconds and caps generated output at 1,024 tokens. Its in-memory limit allows 10 requests per client per minute **per running function instance**. Serverless instances do not share memory, so this is a best-effort safeguard, not a distributed quota; a public high-traffic deployment should add a durable rate limiter, provider usage alerts, and billing limits.

## Tests

Run the API unit tests with:

```sh
npm test
```

The tests mock the Gemini service and do not require a live API key or incur provider charges. The suite also covers multilingual text, context limits and transcript formatting.

## Project layout

```text
.
├── api/
│   └── chat.js          # Validated, rate-limited Gemini proxy
├── test/
│   └── chat.test.js     # API behavior tests
├── app.js               # Browser chat behavior
├── chat-utils.js        # Request bounds and transcript formatting
├── i18n.js              # English and Central Kurdish interface strings
├── demo.js              # Local prepared examples (no API key)
├── index.html           # Vercel static entry point
├── styles.css           # Responsive interface styles
├── vercel.json          # Browser security headers
└── package.json         # Node module mode and test command
```

## Privacy

Conversation content is held in browser memory only for the current page session and sent to Google's Gemini API when you submit a message. The project does not persist chat history or include analytics. If you choose Download chat, a plaintext copy is saved by your browser. The interface language setting does not guarantee an answer in that language; ask the model in your preferred language. Google Gemini receives the messages and applies its own data-handling terms. Avoid sending sensitive or confidential information.

## Central Kurdish (سۆرانی)

لە هەڵبژاردنی زمان لە سەرەوەی ڕووکارەکە، کوردی هەڵبژێرە. گفتوگۆکە دەتوانیت بە فایلی دەق دابگریت. بەرنامەکە گفتوگۆ لە سێرڤەرەکە هەڵناگرێت، بەڵام پەیامەکان بۆ Google Gemini دەنێردرێن.

Corrections to the Sorani translation, keyboard accessibility, and right-to-left layout are welcome. Please describe specific issues and include reproduction steps.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and pull request guidance.

## License

This project is distributed under the MIT License. See [LICENSE](LICENSE).
