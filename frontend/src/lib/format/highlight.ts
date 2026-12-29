export interface TextPart {
  readonly text: string
  readonly isMatch: boolean
}

/**
 * Splits text into the parts that match the query and the parts that don't. Matching ignores case
 * and looks for the whole query, so it can miss text that the palette's fuzzy search matched.
 */
export function highlightParts(text: string, query: string): TextPart[] {
  const trimmed = query.trim()
  if (trimmed === '') return [{ text, isMatch: false }]

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Splitting on a capturing group puts each match at an odd index.
  return text
    .split(new RegExp(`(${escaped})`, 'gi'))
    .map((part, index) => ({ text: part, isMatch: index % 2 === 1 }))
    .filter((part) => part.text !== '')
}
