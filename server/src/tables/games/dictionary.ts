import { createRequire } from 'node:module';

let words: Set<string> | null = null;

export function isWord(word: string): boolean {
  if (!words) {
    const list = createRequire(import.meta.url)('an-array-of-english-words') as string[];
    words = new Set(list);
  }
  return words.has(word.toLowerCase());
}
