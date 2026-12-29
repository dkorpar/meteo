/** Lowercase and strip diacritics (đ has no decomposition, so it is mapped by hand). */
export function fold(text: string): string {
  return text
    .toLocaleLowerCase('hr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

/** "ZAGREB-GRIČ" -> "zagreb-gric", "NP KRKA - LOZOVAC" -> "np-krka-lozovac" */
export function slugify(code: string): string {
  return fold(code)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
