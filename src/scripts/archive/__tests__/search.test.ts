import { describe, expect, it } from 'vitest';
import { searchableText, unescapeText, type Tweet } from '../tweets';

describe('archive tweet text normalization', () => {
  it('unescapes HTML entities without double-unescaping', () => {
    expect(unescapeText('Tom &amp; Jerry &lt;3 &gt; all')).toBe('Tom & Jerry <3 > all');
    expect(unescapeText('&amp;lt;tag&amp;gt;')).toBe('&lt;tag&gt;');
  });

  it('matches normalized lowercase unescaped text via searchableText', () => {
    const tweet: Tweet = {
      id: '1',
      ts: '2012-05-01 12:00',
      text: 'Mac &amp; Cheese &lt;3',
    };
    expect(searchableText(tweet)).toBe('mac & cheese <3');
    expect(searchableText(tweet).includes('mac & cheese')).toBe(true);
    expect(searchableText(tweet).includes('<3')).toBe(true);
  });
});
