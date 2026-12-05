import { expect, test } from '@playwright/test'

import {
  TOC_SEARCH_THRESHOLD,
  filterFlatToc,
  flattenToc,
} from '../../src/lib/toc-utils'
import type { TocItem } from '../../src/types/reader-navigation'

const toc: TocItem[] = [
  {
    label: 'Chapter One',
    href: 'ch1.xhtml',
    subitems: [
      { label: 'Section 1.1', href: 'ch1.xhtml#one' },
      { label: 'Section 1.2', href: 'ch1.xhtml#two' },
    ],
  },
  { label: 'Chapter Two', href: 'ch2.xhtml' },
]

test.describe('flattenToc', () => {
  test('flattens nested items in document order', () => {
    const flat = flattenToc(toc)
    expect(flat.map((item) => item.label)).toEqual([
      'Chapter One',
      'Section 1.1',
      'Section 1.2',
      'Chapter Two',
    ])
    expect(flat.map((item) => item.depth)).toEqual([0, 1, 1, 0])
  })

  test('builds unique stable keys', () => {
    const keys = flattenToc(toc).map((item) => item.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(flattenToc(toc).map((item) => item.key)).toEqual(keys)
    expect(keys).toEqual([
      '0-0-ch1.xhtml',
      '0-0-ch1.xhtml/1-0-ch1.xhtml#one',
      '0-0-ch1.xhtml/1-1-ch1.xhtml#two',
      '0-1-ch2.xhtml',
    ])
  })

  test('keeps hrefs intact', () => {
    expect(flattenToc(toc).map((item) => item.href)).toEqual([
      'ch1.xhtml',
      'ch1.xhtml#one',
      'ch1.xhtml#two',
      'ch2.xhtml',
    ])
  })
})

test.describe('filterFlatToc', () => {
  const flat = flattenToc(toc)

  test('returns everything for an empty query', () => {
    expect(filterFlatToc(flat, '')).toBe(flat)
    expect(filterFlatToc(flat, '   ')).toBe(flat)
  })

  test('matches labels case-insensitively', () => {
    expect(filterFlatToc(flat, 'chapter two').map((item) => item.label)).toEqual([
      'Chapter Two',
    ])
    expect(filterFlatToc(flat, 'SECTION').map((item) => item.label)).toEqual([
      'Section 1.1',
      'Section 1.2',
    ])
  })

  test('matches hrefs too', () => {
    expect(filterFlatToc(flat, 'ch1.xhtml#two').map((item) => item.label)).toEqual([
      'Section 1.2',
    ])
  })

  test('returns nothing when nothing matches', () => {
    expect(filterFlatToc(flat, 'missing')).toEqual([])
  })

  test('threshold is 50 entries', () => {
    expect(TOC_SEARCH_THRESHOLD).toBe(50)
  })
})
