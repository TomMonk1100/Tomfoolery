/** Wraps every match of `words` (lower case) in <mark>, text node by text node. */
export function markWords(into: HTMLElement, words: string): void {
  if (!words) return;
  const walker = document.createTreeWalker(into, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (let text of texts) {
    for (let at = text.data.toLowerCase().indexOf(words); at >= 0; at = text.data.toLowerCase().indexOf(words)) {
      const hit = text.splitText(at);
      text = hit.splitText(words.length);
      const mark = document.createElement('mark');
      hit.replaceWith(mark);
      mark.append(hit);
    }
  }
}
