import { expect, test } from '@playwright/test'

import { toMyReaderUrl } from '../../src/lib/book-url'
import { formatFileSize, formatPercent } from '../../src/lib/utils'

test.describe('formatFileSize', () => {
  test('formats bytes below 1 KB', () => {
    expect(formatFileSize(0)).toBe('0 B')
    expect(formatFileSize(1)).toBe('1 B')
    expect(formatFileSize(1023)).toBe('1023 B')
  })

  test('formats kilobytes with one decimal', () => {
    expect(formatFileSize(1024)).toBe('1.0 KB')
    expect(formatFileSize(1536)).toBe('1.5 KB')
    expect(formatFileSize(1024 * 1024 - 1)).toBe('1024.0 KB')
  })

  test('formats megabytes with one decimal', () => {
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB')
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe('1.5 MB')
    expect(formatFileSize(25 * 1024 * 1024)).toBe('25.0 MB')
  })
})

test.describe('formatPercent', () => {
  test('rounds to the nearest integer', () => {
    expect(formatPercent(0)).toBe('0%')
    expect(formatPercent(33.3)).toBe('33%')
    expect(formatPercent(33.5)).toBe('34%')
    expect(formatPercent(99.9)).toBe('100%')
    expect(formatPercent(100)).toBe('100%')
  })
})

test.describe('toMyReaderUrl', () => {
  test('encodes the path into the custom protocol query', () => {
    expect(toMyReaderUrl('/tmp/a.epub')).toBe(
      'myreader://open/a.epub?path=%2Ftmp%2Fa.epub',
    )
  })

  test('encodes spaces, backslashes and non-ascii characters', () => {
    expect(toMyReaderUrl('C:\\Books\\我的书.epub')).toBe(
      `myreader://open/${encodeURIComponent('我的书.epub')}?path=${encodeURIComponent('C:\\Books\\我的书.epub')}`,
    )
    expect(toMyReaderUrl('a b#c.txt')).toContain('a%20b%23c.txt')
  })
})
