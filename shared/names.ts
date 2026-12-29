const SMALL_WORDS = new Set(['na', 'u', 'i', 'kod']);
const UPPER_WORDS = new Set(['np', 'pp']);

/** "ZAGREB-GRIČ" -> "Zagreb-Grič", "BIOGRAD NA MORU" -> "Biograd na Moru", "NP KRKA - LOZOVAC" -> "NP Krka - Lozovac" */
export function displayName(code: string): string {
  return code
    .toLocaleLowerCase('hr')
    .split(' ')
    .map((word, i) => {
      if (UPPER_WORDS.has(word)) return word.toUpperCase();
      if (i > 0 && SMALL_WORDS.has(word)) return word;
      if (word === 'luka' && code.startsWith('ZRAČNA')) return word;
      return word
        .split('-')
        .map(part => part.charAt(0).toLocaleUpperCase('hr') + part.slice(1))
        .join('-');
    })
    .join(' ');
}
