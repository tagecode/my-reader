import { expect, test } from '@playwright/test'

import {
  isLocalePreference,
  resolveAppLocale,
  resolveLanguageTag,
  resolveSystemLocaleFromTags,
} from '../../src/lib/i18n/locale'

test.describe('resolveLanguageTag', () => {
  const cases: Array<[string, string | null]> = [
    ['zh-CN', 'zh-CN'],
    ['zh', 'zh-CN'],
    ['ZH_cn', 'zh-CN'],
    ['zh-Hans-CN', 'zh-CN'],
    ['zh-Hant', 'zh-TW'],
    ['zh-Hant-TW', 'zh-TW'],
    ['zh-TW', 'zh-TW'],
    ['zh-HK', 'zh-TW'],
    ['zh-MO', 'zh-TW'],
    ['zh-tw-extra', 'zh-TW'],
    ['en', 'en'],
    ['en-US', 'en'],
    ['EN_gb', 'en'],
    ['fr-FR', null],
    ['ja', null],
    ['', null],
    ['   ', null],
  ]

  for (const [tag, expected] of cases) {
    test(`${JSON.stringify(tag)} -> ${expected}`, () => {
      expect(resolveLanguageTag(tag)).toBe(expected)
    })
  }
})

test.describe('resolveSystemLocaleFromTags', () => {
  test('uses the first supported tag', () => {
    expect(resolveSystemLocaleFromTags(['fr-FR', 'zh-HK', 'en-US'])).toBe('zh-TW')
    expect(resolveSystemLocaleFromTags(['de', 'en-GB'])).toBe('en')
  })

  test('falls back to en when nothing is supported', () => {
    expect(resolveSystemLocaleFromTags([])).toBe('en')
    expect(resolveSystemLocaleFromTags(['fr', 'ja'])).toBe('en')
  })
})

test.describe('resolveAppLocale', () => {
  test('keeps explicit supported preferences', () => {
    expect(resolveAppLocale('zh-CN')).toBe('zh-CN')
    expect(resolveAppLocale('zh-TW')).toBe('zh-TW')
    expect(resolveAppLocale('en')).toBe('en')
  })

  test('treats missing/system as system locale', () => {
    for (const value of [undefined, null, '', 'system']) {
      expect(['zh-CN', 'zh-TW', 'en']).toContain(resolveAppLocale(value))
    }
  })

  test('unknown preferences fall back to en', () => {
    expect(resolveAppLocale('fr-FR')).toBe('en')
    expect(resolveAppLocale('zh-HK')).toBe('en')
  })
})

test.describe('isLocalePreference', () => {
  test('accepts only the four persisted values', () => {
    expect(isLocalePreference('system')).toBe(true)
    expect(isLocalePreference('zh-CN')).toBe(true)
    expect(isLocalePreference('zh-TW')).toBe(true)
    expect(isLocalePreference('en')).toBe(true)
    expect(isLocalePreference('zh')).toBe(false)
    expect(isLocalePreference('')).toBe(false)
  })
})
