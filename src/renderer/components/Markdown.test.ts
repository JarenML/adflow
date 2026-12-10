import { describe, expect, it } from 'vitest';
import { looksLikeMarkdown } from './Markdown';

describe('looksLikeMarkdown', () => {
  it('spots headings, lists, tables, fences and bold', () => {
    for (const t of ['## 1. Pipeline', 'texto\n- uno\n- dos', '| a | b |\n|---|---|', '```\ncode\n```', 'Usa **siempre** el logo']) expect(looksLikeMarkdown(t)).toBe(true);
  });
  it('leaves plain text alone', () => {
    expect(looksLikeMarkdown('Guion y escenas.\nUna línea normal con 3 * 4 = 12.')).toBe(false);
  });
});
