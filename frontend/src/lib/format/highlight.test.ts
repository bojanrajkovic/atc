import { describe, expect, it } from 'vitest'
import { highlightParts } from './highlight'

const plain = (text: string) => ({ text, isMatch: false })
const match = (text: string) => ({ text, isMatch: true })

describe('highlightParts', () => {
  it.each(['', '   '])('returns the text whole when the query is %j', (query) => {
    expect(highlightParts('hello world', query)).toEqual([plain('hello world')])
  })

  it('splits around every match', () => {
    expect(highlightParts('unit test, e2e test', 'test')).toEqual([
      plain('unit '),
      match('test'),
      plain(', e2e '),
      match('test'),
    ])
  })

  it('ignores case and keeps the case of the text', () => {
    expect(highlightParts('LINUX x86', 'lin')).toEqual([match('LIN'), plain('UX x86')])
  })

  it('matches regex characters in the query literally', () => {
    expect(highlightParts('test.example', '.')).toEqual([
      plain('test'),
      match('.'),
      plain('example'),
    ])
  })

  it('returns no parts for empty text', () => {
    expect(highlightParts('', 'query')).toEqual([])
  })
})
