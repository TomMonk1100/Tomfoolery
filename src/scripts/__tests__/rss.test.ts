import { describe, it, expect } from 'vitest';
import { stripMarkdown } from '../../utils/rss.utils';

describe('stripMarkdown', () => {
  it('preserves literal hyphens in words and date ranges like cosmic-clouds, big-mouthed, 2015-2016', () => {
    const input = 'The cosmic-clouds and big-mouthed creatures of 2015-2016 were legendary.';
    const result = stripMarkdown(input);
    expect(result).toBe('The cosmic-clouds and big-mouthed creatures of 2015-2016 were legendary.');
  });

  it('removes markdown formatting like headings, blockquotes, bold, italics, links, and code', () => {
    const input = '# Heading\n> Blockquote\n**Bold** *Italic* `code` [link text](https://example.com) ---';
    const result = stripMarkdown(input);
    expect(result).toBe('Heading Blockquote Bold Italic code link text');
  });

  it('handles undefined or empty input gracefully', () => {
    expect(stripMarkdown(undefined)).toBe('');
    expect(stripMarkdown('')).toBe('');
  });
});
