// A deterministic, local demo. No network calls and no claim to be an AI model.
const lessons = {
  en: {
    explain: { prompt: "What is open-source software?", reply: "Open-source software makes its source code available under a license that permits people to use, inspect, modify, and share it. This demo is a fixed example, not an AI-generated answer." },
    code: { prompt: "Show a simple JavaScript loop.", reply: "for (let i = 1; i <= 3; i++) {\n  console.log(i);\n}\n\nThis prints 1, 2, and 3. This demo is a fixed example, not an AI-generated answer." },
    plan: { prompt: "How can I plan a study session?", reply: "1. Choose one topic.\n2. Review your notes and create practice questions.\n3. Check your answers and revisit the parts you found difficult.\n\nThis is a fixed example." },
  },
  ckb: {
    explain: { prompt: "نەرمەکاڵای سەرچاوە کراوە چییە؟", reply: "نەرمەکاڵای سەرچاوە کراوە کۆدی سەرچاوەکەی بە مۆڵەتێک بەردەست دەکات کە ڕێگە بە بەکارهێنان، خوێندنەوە، دەستکاریکردن و بڵاوکردنەوە دەدات. ئەمە نموونەیەکی ئامادەکراوە، نەک وەڵامی AI." },
    code: { prompt: "نموونەیەکی سادەی loop لە JavaScript پیشان بدە.", reply: "for (let i = 1; i <= 3; i++) {\n  console.log(i);\n}\n\nئەم کۆدە ژمارەکانی ١، ٢ و ٣ چاپ دەکات. ئەمە نموونەیەکی ئامادەکراوە." },
    plan: { prompt: "چۆن پلانی خوێندن دابنێم؟", reply: "١. یەک بابەت هەڵبژێرە.\n٢. تێبینییەکانت بخوێنەوە و پرسیاری ڕاهێنان دروست بکە.\n٣. وەڵامەکانت بپشکنە و بەشی قورس دووبارە بخوێنەوە.\n\nئەمە نموونەیەکی ئامادەکراوە." },
  },
};
const normalizeLocale = locale => locale === "ckb" ? "ckb" : "en";
export const isDemoMode = search => new URLSearchParams(search).get("demo") === "1";
export const demoExamples = locale => Object.values(lessons[normalizeLocale(locale)]).map(item => item.prompt);
export function demoReply(message, locale) {
  const key = normalizeLocale(locale);
  const text = message.trim();
  const match = Object.values(lessons.en).concat(Object.values(lessons.ckb)).find(item => item.prompt === text);
  if (match) return match.reply;
  return key === "ckb"
    ? "ئەم دۆخە تەنها نموونەی ئامادەکراو پیشان دەدات و AI نییە. یەکێک لە نموونەکان هەڵبژێرە یان بۆ گفتوگۆی واقعی بڕۆ بۆ دۆخی AI."
    : "This local demo only shows prepared examples. Choose an example or open live AI mode to ask your own question.";
}
