// The English dictionary used to check Hangman words: the an-array-of-english-words package
// (about 275,000 lowercase words). It is loaded the first time a word is checked, then kept.
import { createRequire } from 'node:module';

let words: Set<string> | null = null;

/** Is this a real English word? Any letter case. */
export function isWord(word: string): boolean {
  if (!words) {
    const list = createRequire(import.meta.url)('an-array-of-english-words') as string[];
    words = new Set(list);
  }
  return words.has(word.toLowerCase());
}
