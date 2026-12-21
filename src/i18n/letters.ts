/**
 * Split a word into the units a reader sees as letters, for letter-by-letter animation.
 * Vowel signs stay with their consonant, and Hindi / Telugu / Kannada conjuncts (consonant + virama +
 * consonant) stay whole. Arabic and Urdu letters join across the word, so it comes back in one piece.
 */
export function splitLetters(word: string): string[] {
  if (/\p{Script=Arabic}/u.test(word) || typeof Intl.Segmenter !== 'function') return [word];
  const letters: string[] = [];
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word)) {
    const last = letters.length - 1;
    if (last >= 0 && /[्్್]‍?$/.test(letters[last])) letters[last] += segment;
    else letters.push(segment);
  }
  return letters;
}
