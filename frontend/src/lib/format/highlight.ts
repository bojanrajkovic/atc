export interface TextPart {
  readonly text: string
  readonly isMatch: boolean
}

/**
 * Splits text into the parts that match the query and the parts that don't. It looks for the whole
 * query, ignoring case, so a result that the palette's fuzzy search found can have no match here.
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
