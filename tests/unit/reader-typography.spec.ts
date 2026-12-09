import { expect, test } from '@playwright/test'

import {
  DEFAULT_READER_TYPOGRAPHY,
  getReaderTypography,
  readerFontStack,
} from '../../src/lib/reader-typography'

test.describe('reader typography settings', () => {
  test('falls back to documented defaults', () => {
    expect(getReaderTypography({})).toEqual(DEFAULT_READER_TYPOGRAPHY)
  })

  test('accepts valid values and rejects unknown font families', () => {
    expect(
      getReaderTypography({
        fontFamily: 'sans',
        lineHeight: '2.1',
        paragraphSpacing: '1.2',
        pageMargin: '32',
      }),
    ).toEqual({
      fontFamily: 'sans',
      lineHeight: 2.1,
      paragraphSpacing: 1.2,
      pageMargin: 32,
    })
    expect(getReaderTypography({ fontFamily: 'comic' }).fontFamily).toBe('serif')
  })

  test('clamps out-of-range values', () => {
    expect(
      getReaderTypography({
        lineHeight: '9',
        paragraphSpacing: '-1',
        pageMargin: '999',
      }),
    ).toMatchObject({ lineHeight: 2.6, paragraphSpacing: 0, pageMargin: 64 })
  })

  test('returns bundled CJK font stacks', () => {
    expect(readerFontStack('serif')).toContain('Noto Serif SC')
    expect(readerFontStack('sans')).toContain('Noto Sans SC')
  })
})
