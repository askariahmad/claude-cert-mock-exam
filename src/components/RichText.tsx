import { Fragment } from 'react';

const INLINE_TOKEN_RE =
  /(`[^`]+`|--(?:output-format|json-schema|print|resume|continue)\b|CLAUDE\.md|\.claude\/(?:rules|commands|skills)\/?|\.mcp\.json|stop_reason|tool_use_id|tool_result|tool_choice|tool_use|end_turn|custom_id|max_tokens|isError|fork_session)/g;

function renderInline(text: string) {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    INLINE_TOKEN_RE.lastIndex = 0;
    if (INLINE_TOKEN_RE.test(part)) {
      INLINE_TOKEN_RE.lastIndex = 0;
      return <code key={idx}>{part}</code>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

/**
 * Safely renders multi-line question prose, fenced code blocks (```...```),
 * bullet lists, and inline Claude SDK / CLI code tokens.
 */
export function RichText({ text }: { text: string }) {
  if (!text) return null;

  const segments = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="rich-text">
      {segments.map((seg, segIdx) => {
        if (!seg) return null;
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\r?\n/, '');
          return (
            <pre key={segIdx} className="code-block">
              <code>{inner.trimEnd()}</code>
            </pre>
          );
        }

        const paragraphs = seg.split(/\n{2,}/);
        return (
          <Fragment key={segIdx}>
            {paragraphs.map((para, pIdx) => {
              const trimmed = para.trim();
              if (!trimmed) return null;
              const lines = trimmed.split(/\r?\n/);
              const isBulletList = lines.length > 1 && lines.every((l) => /^\s*[-*]\s+/.test(l));
              if (isBulletList) {
                return (
                  <ul key={pIdx} className="rich-list">
                    {lines.map((l, lIdx) => (
                      <li key={lIdx}>{renderInline(l.replace(/^\s*[-*]\s+/, ''))}</li>
                    ))}
                  </ul>
                );
              }
              return (
                <p key={pIdx}>
                  {lines.map((line, lIdx) => (
                    <Fragment key={lIdx}>
                      {lIdx > 0 && <br />}
                      {renderInline(line)}
                    </Fragment>
                  ))}
                </p>
              );
            })}
          </Fragment>
        );
      })}
    </div>
  );
}
