import React from 'react';
import { Link } from 'react-router-dom';

function isSafeExternalUrl(url) {
  const trimmed = String(url || '').trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:')
  );
}

function isSafeInternalPath(url) {
  const trimmed = String(url || '').trim();
  return trimmed.startsWith('/') && !trimmed.startsWith('//');
}

function renderInlineTokens(text, onNavigate, keyPrefix) {
  const input = String(text || '');
  const nodes = [];
  // Matches [label](url), **bold**, *italic*, or `code`
  const tokenRegex = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`/g;
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(input.slice(lastIndex, match.index));
    }

    const key = `${keyPrefix}-tok-${idx++}`;
    if (match[1] !== undefined && match[2] !== undefined) {
      const label = match[1];
      const url = match[2].trim();
      if (isSafeInternalPath(url)) {
        nodes.push(
          <Link
            key={key}
            to={url}
            onClick={onNavigate}
            className="font-semibold text-purple-700 underline decoration-purple-300 underline-offset-2 hover:text-purple-900"
          >
            {label}
          </Link>,
        );
      } else if (isSafeExternalUrl(url)) {
        nodes.push(
          <a
            key={key}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-purple-700 underline decoration-purple-300 underline-offset-2 hover:text-purple-900"
          >
            {label}
          </a>,
        );
      } else {
        // Unsafe scheme (e.g. javascript:, data:) -> render as plain text
        nodes.push(label);
      }
    } else if (match[3] !== undefined) {
      nodes.push(
        <strong key={key} className="font-bold text-slate-900">
          {renderInlineTokens(match[3], onNavigate, `${key}-b`)}
        </strong>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <em key={key} className="italic">
          {renderInlineTokens(match[4], onNavigate, `${key}-i`)}
        </em>,
      );
    } else if (match[5] !== undefined) {
      nodes.push(
        <code key={key} className="px-1 py-0.5 rounded bg-slate-100 text-purple-900 font-mono text-[11px]">
          {match[5]}
        </code>,
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < input.length) {
    nodes.push(input.slice(lastIndex));
  }

  return nodes;
}

/**
 * Safe Markdown renderer for assistant chat messages.
 * Renders paragraphs, bullet/ordered lists, bold/italic, inline code,
 * and validated internal/external links using pure React elements.
 */
export default function ChatMarkdown({ text, onNavigate }) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Bullet list block (- , * , • )
    if (/^(?:[-*•])\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^(?:[-*•])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^(?:[-*•])\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="list-disc pl-4 space-y-1 my-1">
          {items.map((item, itemIdx) => (
            <li key={`li-${itemIdx}`} className="leading-relaxed">
              {renderInlineTokens(item, onNavigate, `ul-${blocks.length}-${itemIdx}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered list block (1. , 2. )
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${blocks.length}`} className="list-decimal pl-4 space-y-1 my-1">
          {items.map((item, itemIdx) => (
            <li key={`oli-${itemIdx}`} className="leading-relaxed">
              {renderInlineTokens(item, onNavigate, `ol-${blocks.length}-${itemIdx}`)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph block (collect consecutive non-empty, non-list lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(?:[-*•])\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p key={`p-${blocks.length}`} className="leading-relaxed">
        {paraLines.map((line, lineIdx) => (
          <React.Fragment key={`pl-${lineIdx}`}>
            {lineIdx > 0 && <br />}
            {renderInlineTokens(line, onNavigate, `p-${blocks.length}-${lineIdx}`)}
          </React.Fragment>
        ))}
      </p>,
    );
  }

  return <div className="space-y-1.5">{blocks}</div>;
}
