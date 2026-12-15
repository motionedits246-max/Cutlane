import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { AiReplyMarkdown } = await server.ssrLoadModule("/src/ai-reply-markdown.tsx");
  const text = [
    "# Final summary",
    "",
    "**Completed**",
    "",
    "- Added *Intro*",
    "- Imported `intro.webm`",
    "",
    "| Asset | Length |",
    "| --- | --- |",
    "| Intro | 8s |",
    "",
    "[Docs](https://example.com/docs) [Unsafe](javascript:alert%281%29) [Local](file:///C:/secret)",
    "",
    "![Untrusted image](https://example.com/track.png)",
    "",
    "<script>alert(1)</script>",
  ].join("\n");
  const render = (allowExternalLinks) => renderToStaticMarkup(createElement(AiReplyMarkdown, { text, allowExternalLinks }));
  const browser = render(true);
  assert.match(browser, /<h1>Final summary<\/h1>/);
  assert.match(browser, /<strong>Completed<\/strong>/);
  assert.match(browser, /<li>Added <em>Intro<\/em><\/li>/);
  assert.match(browser, /<code>intro\.webm<\/code>/);
  assert.match(browser, /<div class="ai-markdown-table"><table>/);
  assert.match(browser, /<a href="https:\/\/example\.com\/docs" target="_blank" rel="noopener noreferrer">Docs<\/a>/);
  assert.doesNotMatch(browser, /javascript:|file:\/\/|<script|<img|track\.png/);
  assert.doesNotMatch(render(false), /<a\b/);
  console.log("AI Studio Markdown: headings, formatting, lists, code, tables, and inert unsafe content passed.");
} finally {
  await server.close();
}
