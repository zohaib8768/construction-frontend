import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Agent answers as GitHub-flavoured Markdown (lists, nested lists, tables, code, links).
// Safe by construction: raw HTML is shown as literal text, never interpreted, images are
// dropped, and only http(s) links become anchors, opened in a new tab without a referrer.

function external(href?: string) {
  if (!href) return null;
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

const bareHost = (host: string) => host.replace(/^www\./, "");

// Web search cites pages inline as "([example.com](url))"; drop the brackets so they render as chips.
const CITATION = /\s?\(\[([a-z0-9-]+(?:\.[a-z0-9-]+)+)\]\((https?:\/\/[^\s()]+)\)\)/gi;
export const tidyCitations = (text: string) => text.replace(CITATION, " [$1]($2)");

const components: Components = {
  a({ href, children }) {
    const url = external(href);
    if (!url) return <>{children}</>;
    // A link labelled with its own domain is a citation: show it as a compact source chip.
    const cite = typeof children === "string" && bareHost(children.toLowerCase()) === bareHost(url.hostname);
    return <a href={url.href} className={cite ? "agent-cite" : undefined} target="_blank" rel="noopener noreferrer nofollow" title={url.hostname}>{children}</a>;
  },
  img: () => null,
  table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>,
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h3>{children}</h3>,
};

export function AgentMarkdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  return <div className={streaming ? "agent-markdown is-streaming" : "agent-markdown"}>
    <Markdown remarkPlugins={[remarkGfm]} components={components}>{tidyCitations(text)}</Markdown>
  </div>;
}

export type AgentSource = { url: string; title: string };

export function AgentSources({ sources }: { sources: AgentSource[] }) {
  const links = sources.map(source => ({ ...source, url: external(source.url) })).filter((source): source is AgentSource & { url: URL } => source.url !== null);
  if (!links.length) return null;
  return <nav className="agent-sources" aria-label="Web sources">
    <span className="agent-sources-label">Sources</span>
    <ol>{links.map(source => <li key={source.url.href}>
      <a href={source.url.href} target="_blank" rel="noopener noreferrer nofollow" title={source.title}>
        <span className="agent-source-title">{source.title === source.url.href ? bareHost(source.url.hostname) : source.title}</span>
        <small>{bareHost(source.url.hostname)}</small>
      </a>
    </li>)}</ol>
  </nav>;
}
