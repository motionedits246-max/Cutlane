import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

const plugins = [remarkGfm];

function safeUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    // An assistant answer must not navigate to a local path or app protocol.
  }
  return undefined;
}

export function AiReplyMarkdown({ text, allowExternalLinks = false }: { text: string; allowExternalLinks?: boolean }) {
  const components: Components = {
    a: ({ href, children }) => href && allowExternalLinks
      ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
      : <span title={href}>{children}</span>,
    // Model output cannot initiate image downloads or track who opens a chat.
    img: ({ alt }) => alt ? <span>{alt}</span> : null,
    table: ({ children }) => <div className="ai-markdown-table"><table>{children}</table></div>,
  };
  return <Markdown skipHtml remarkPlugins={plugins} urlTransform={safeUrl} components={components}>{text}</Markdown>;
}
