import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import {
  cleanDataDir,
  createDataDir,
  importPaths,
  launchApp,
  openBookByCard,
} from './support'
import { writeTxtFixture } from './fixtures'

/**
 * 阅读设置验收：阅读器浮层里的字号/宽度即时生效、Esc 返回�? * 设置页修改后在下次打开时生效并持久化�? */
test.describe.configure({ mode: 'serial' })

test.describe('Reader settings', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string
  let bookId = ''

  const contentStyle = (property: 'fontSize' | 'maxWidth') =>
    page
      .getByTestId('txt-content')
      .evaluate(
        (el, prop) => getComputedStyle(el)[prop as 'fontSize' | 'maxWidth'],
        property,
      )

  const pressOnRange = async (testId: string, key: string, times: number) => {
    const slider = page.locator(testId)
    await slider.focus()
    for (let i = 0; i < times; i += 1) {
      await page.keyboard.press(key)
    }
  }

  test.beforeAll(async () => {
    dataDir = createDataDir('settings')
    const txt = writeTxtFixture(dataDir)
    ;({ app, page } = await launchApp(dataDir))

    const result = await importPaths(page, [txt])
    bookId = result.imported[0]!
    await page.reload()
    await openBookByCard(page, bookId)
    await expect(page.getByTestId('txt-content')).toBeVisible({ timeout: 20_000 })
  })

  test.afterAll(async () => {
    await app?.close()
    cleanDataDir(dataDir)
  })

  test('in-reader sliders apply immediately', async () => {
    await expect.poll(() => contentStyle('fontSize')).toBe('18px')

    await page.getByTestId('reader-settings').click()
    // 18 �?24
    await pressOnRange('#reader-font-size', 'ArrowRight', 6)
    await expect.poll(() => contentStyle('fontSize')).toBe('24px')

    // 720 �?600
    await pressOnRange('#reader-width', 'ArrowLeft', 6)
    await expect.poll(() => contentStyle('maxWidth')).toBe('600px')

    await page.getByTestId('reader-settings').click()
    await expect.poll(async () =>
      page.evaluate(async () => (await window.electronAPI.getSettings()).fontSize),
    ).toBe('24')
  })

  test('escape returns to the library', async () => {
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('library-page')).toBeVisible({ timeout: 10_000 })
  })

  test('settings page values apply to the next reading session', async () => {
    await page.getByTestId('nav-settings').click()
    await page.getByTestId('settings-tab-reading').click()
    await page.getByTestId('font-size-input').fill('20')
    await page.getByTestId('reading-width-input').fill('800')
    await page.getByTestId('save-reading').click()

    await expect
      .poll(async () =>
        page.evaluate(async () => (await window.electronAPI.getSettings()).readingWidth),
      )
      .toBe('800')

    await page.getByTestId('nav-library').click()
    await openBookByCard(page, bookId)
    await expect.poll(() => contentStyle('fontSize'), { timeout: 20_000 }).toBe('20px')
    await expect.poll(() => contentStyle('maxWidth')).toBe('800px')
  })
})
