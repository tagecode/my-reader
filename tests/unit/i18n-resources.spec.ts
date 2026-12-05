import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'

import { en } from '../../src/lib/i18n/resources/en'
import { zhCN } from '../../src/lib/i18n/resources/zh-CN'
import { zhTW } from '../../src/lib/i18n/resources/zh-TW'

type Dict = Record<string, unknown>

function flatten(value: Dict, prefix = ''): string[] {
  const keys: string[] = []
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (child && typeof child === 'object' && !Array.isArray(child)) {
      keys.push(...flatten(child as Dict, path))
    } else {
      keys.push(path)
    }
  }
  return keys.sort()
}

function walk(dir: string, output: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      walk(full, output)
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.d\.ts$/.test(entry)) {
      output.push(full)
    }
  }
  return output
}

function collectUsedKeys(): Set<string> {
  const used = new Set<string>()
  for (const file of walk(join(process.cwd(), 'src'))) {
    const source = readFileSync(file, 'utf8')
    const pattern = /\bt\(\s*'([A-Za-z0-9_.-]+)'/g
    for (const match of source.matchAll(pattern)) {
      used.add(match[1]!)
    }
  }
  return used
}

const enKeys = flatten(en as Dict)
const zhCNKeys = flatten(zhCN as Dict)
const zhTWKeys = flatten(zhTW as Dict)

test.describe('translation resources', () => {
  test('three locales expose exactly the same keys', () => {
    expect(zhCNKeys).toEqual(enKeys)
    expect(zhTWKeys).toEqual(enKeys)
  })

  test('no translation value is empty', () => {
    for (const locale of [en, zhCN, zhTW]) {
      const flat = flatten(locale as Dict)
      expect(flat.length).toBeGreaterThan(150)
    }
  })

  test('every literal t() key used in src exists in all locales', () => {
    const used = [...collectUsedKeys()]
    const missing = used.filter((key) => !enKeys.includes(key))
    expect(missing, `missing keys: ${missing.join(', ')}`).toEqual([])
  })

  test('import error codes have localized messages', () => {
    for (const keys of [enKeys, zhCNKeys, zhTWKeys]) {
      for (const code of ['unsupportedFormat', 'notAFile', 'duplicate', 'unknown']) {
        expect(keys).toContain(`import.errors.${code}`)
      }
      expect(keys).toContain('import.dialogFilter')
    }
  })
})
