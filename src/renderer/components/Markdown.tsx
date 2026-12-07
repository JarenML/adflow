// A small Markdown renderer for the playbook's text: headings, lists, tables, code, quotes, rules and
// inline bold/italic/code/links. Builds React elements (never HTML strings), so the text cannot inject markup.
// ponytail: covers what the playbook uses; a library (react-markdown) if it ever needs footnotes or HTML.
import type { ReactNode } from 'react';

/** The text uses Markdown (headings, lists, tables, fences or bold), so it is worth formatting. */
export function looksLikeMarkdown(text: string): boolean {
  return /^(#{1,6} |\s*[-*+] |\s*\d+\. |\|.*\||```|> )|\*\*[^*\n]+\*\*/m.test(text);
}

function inline(text: string, key = 0): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(__[^_]+__)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${m.index}`;
    if (m[1]) out.push(<code key={k} className="rounded bg-panel-2 px-1 py-px font-mono text-[0.92em] text-[#b6a5ff]">{t.slice(1, -1)}</code>);
    else if (m[2] || m[3]) out.push(<strong key={k} className="font-semibold text-ink">{inline(t.slice(2, -2), key + 1)}</strong>);
    else if (m[4]) out.push(<em key={k}>{inline(t.slice(1, -1), key + 1)}</em>);
    else {
      const [, label, href] = /\[([^\]]+)\]\(([^)\s]+)\)/.exec(t)!;
      out.push(<span key={k} className="text-brand-2 underline decoration-brand-2/40" title={href}>{label}</span>);
    }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const HEADING = ['text-[17px]', 'text-[15.5px]', 'text-[14px]', 'text-[13px]', 'text-[12.5px]', 'text-[12.5px]'];

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const k = blocks.length;
    if (!line.trim()) {
      i++;
      continue;
    }
    // Code fence
    if (line.trimStart().startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) code.push(lines[i++]);
      i++;
      blocks.push(
        <pre key={k} className="overflow-x-auto rounded-lg border border-line bg-[#07080c] p-3 font-mono text-[11.5px] leading-relaxed text-mute">
          {code.join('\n')}
        </pre>,
      );
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      blocks.push(
        <p key={k} className={`${HEADING[level - 1]} ${level <= 2 ? 'mt-2 border-b border-line pb-1.5' : 'mt-1'} font-semibold text-ink`}>
          {inline(h[2])}
        </p>,
      );
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      blocks.push(<hr key={k} className="border-line" />);
      i++;
      continue;
    }
    // Table: a header row followed by |---|---|
    if (line.trim().startsWith('|') && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? '')) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={k} className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full border-collapse text-[12px]">
            <thead className="bg-panel-2/60">
              <tr>
                {head.map((c, j) => (
                  <th key={j} className="border-b border-line px-2.5 py-1.5 text-left font-semibold text-ink">
                    {inline(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-line/60 last:border-0">
                  {r.map((c, j) => (
                    <td key={j} className="px-2.5 py-1.5 align-top">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (line.startsWith('> ')) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push(
        <blockquote key={k} className="border-l-2 border-brand/50 pl-3 text-faint">
          {inline(quote.join(' '))}
        </blockquote>,
      );
      continue;
    }
    // Lists (nesting by indentation)
    if (/^\s*([-*+]|\d+\.)\s/.test(line)) {
      const items: { depth: number; ordered: boolean; mark: string; text: string }[] = [];
      while (i < lines.length && (/^\s*([-*+]|\d+\.)\s/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        const m = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(lines[i]);
        if (m) items.push({ depth: Math.floor(m[1].replace(/\t/g, '  ').length / 2), ordered: /\d/.test(m[2]), mark: m[2], text: m[3] });
        else items[items.length - 1].text += ` ${lines[i].trim()}`;
        i++;
      }
      blocks.push(
        <ul key={k} className="space-y-1">
          {items.map((it, j) => (
            <li key={j} className="flex gap-2" style={{ paddingLeft: it.depth * 16 }}>
              <span className="shrink-0 select-none text-faint">{it.ordered ? it.mark : '•'}</span>
              <span className="min-w-0">{inline(it.text)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }
    // Paragraph: consecutive plain lines
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6} |\s*([-*+]|\d+\.)\s|```|> |\|)/.test(lines[i])) para.push(lines[i++]);
    if (!para.length) para.push(lines[i++]);
    blocks.push(<p key={k}>{inline(para.join(' '))}</p>);
  }
  return <div className="space-y-2.5 text-[12.5px] leading-relaxed text-mute">{blocks}</div>;
}
