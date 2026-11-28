import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cx } from "../../lib/cx";

// The assistant quotes ticket text, and outside senders write that text, so nothing here may
// turn it into live markup:
// - raw HTML is never rendered: react-markdown shows it as plain text (rehype-raw is deliberately
//   not used), so an injected <script> or <img onerror> is only ever words on the screen;
// - react-markdown's default URL check drops javascript:, data: and other unsafe link targets;
// - images are not loaded: a crafted image address could send what is on the page to another
//   site without anyone clicking, so only the alt text is shown.
const COMPONENTS = {
  a: ({ href, children }) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>
    ) : (
      <span>{children}</span>
    ),
  img: ({ alt }) => <span className="text-mute">[image{alt ? `: ${alt}` : ""}]</span>,
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

const PLUGINS = [remarkGfm];

export function Markdown({ children, className }) {
  return (
    <div className={cx("chat-md", className)}>
      <ReactMarkdown remarkPlugins={PLUGINS} components={COMPONENTS}>
        {children || ""}
      </ReactMarkdown>
    </div>
  );
}
