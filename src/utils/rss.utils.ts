export function stripMarkdown(text: string | undefined): string {
  if (!text) return '';
  return text
    // Remove images: ![alt](url) -> ''
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Remove headings (#)
    .replace(/^#+\s+/gm, '')
    // Remove blockquotes (>)
    .replace(/^>\s+/gm, '')
    // Remove horizontal rules (---)
    .replace(/^---$/gm, '')
    // Remove inline formatting characters (backticks, asterisks, underscores, tildes, hyphens that are not part of words/dates)
    // Wait, requirement 1 states: "without stripping literal hyphens inside words or date ranges (e.g. cosmic-clouds, big-mouthed, 2015-2016) MUST remain intact!"
    // Previously in rss.xml.ts it was: .replace(/[`*_>#~-]+/g, ' ') which stripped hyphens.
    // So we replace backticks, asterisks, underscores, tildes, and standalone or delimiter hyphens, but NOT word-internal hyphens or date range hyphens.
    .replace(/[`*_~]+/g, '')
    .replace(/(^|\s)-+(\s|$)/g, ' ')
    // Clean up extra whitespace/newlines
    .replace(/\s+/g, ' ')
    .trim();
}
