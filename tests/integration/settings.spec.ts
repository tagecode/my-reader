import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { cleanDataDir, createDataDir, launchApp } from '../e2e/support'

const DEFAULTS = {
  theme: 'light',
  fontSize: '18',
  readingWidth: '720',
  locale: 'system',
  libraryView: 'list',
}

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication | undefined
let page: Page

test.beforeAll(async () => {
  dataDir = createDataDir('integration-settings')
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('starts from documented defaults', async () => {
  ;({ app, page } = await launchApp(dataDir))
  const settings = await page.evaluate(() => window.electronAPI.getSettings())
  for (const [key, value] of Object.entries(DEFAULTS)) {
    expect(settings[key]).toBe(value)
  }
})

test('persists modified settings across a restart', async () => {
  await page.evaluate(() =>
    window.electronAPI.setSetting('theme', 'dark'),
  )
  await page.evaluate(() =>
    window.electronAPI.setSetting('fontSize', '24'),
  )
  await page.evaluate(() =>
    window.electronAPI.setSetting('locale', 'zh-TW'),
  )
  const updated = await page.evaluate(() => window.electronAPI.getSettings())
  expect(updated.theme).toBe('dark')
  expect(updated.fontSize).toBe('24')
  expect(updated.locale).toBe('zh-TW')

  await app!.close()
  ;({ app, page } = await launchApp(dataDir))
  const reloaded = await page.evaluate(() => window.electronAPI.getSettings())
  expect(reloaded).toMatchObject({ theme: 'dark', fontSize: '24', locale: 'zh-TW' })
})

test('reset restores defaults', async () => {
  const reset = await page.evaluate(() => window.electronAPI.resetSettings())
  expect(reset.theme).toBe('light')
  expect(reset.fontSize).toBe('18')
  expect(reset.locale).toBe('system')

  const settings = await page.evaluate(() => window.electronAPI.getSettings())
  expect(settings).toMatchObject(DEFAULTS)
})
