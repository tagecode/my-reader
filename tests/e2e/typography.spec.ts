import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeTxtFixture } from './fixtures'
import {
  cleanDataDir,
  createDataDir,
  importPaths,
  launchApp,
  openBookByCard,
} from './support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let bookId: string

test.beforeAll(async () => {
  dataDir = createDataDir('e2e-typography')
  const txtPath = writeTxtFixture(dataDir, 'typography.txt', 80)
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath])
  bookId = result.imported[0]!
  await page.reload()
  await page.locator('[data-testid="library-page"]').waitFor()
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('applies and persists typography and themes from the reader panel', async () => {
  await openBookByCard(page, bookId)
  await page.locator('[data-testid="txt-content"]').waitFor()
  await page.getByTestId('reader-settings').click()

  await page.getByTestId('theme-sepia').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia')

  await page.getByTestId('theme-black').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'black')
  await expect(page.locator('html')).toHaveClass(/dark/)

  await page.getByTestId('reader-font-sans').click()
  await expect
    .poll(() =>
      page
        .getByTestId('txt-content')
        .evaluate((el) => getComputedStyle(el).fontFamily),
    )
    .toContain('Noto Sans SC')

  await page.locator('#reader-line-height').press('ArrowRight')
  await expect(page.getByTestId('txt-content')).toHaveCSS('line-height', '34.2px')

  await page.locator('#reader-page-margin').press('ArrowRight')
  await expect(page.locator('#reader-page-margin')).toHaveValue('4')

  await page.getByTestId('reader-settings').click()
  await page.getByTestId('reader-settings').click()

  await expect(page.getByTestId('theme-black')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByTestId('reader-font-sans')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.locator('#reader-line-height')).toHaveValue('1.9')
  await expect(page.locator('#reader-page-margin')).toHaveValue('4')
})

test('keeps per-book typography separate from global defaults', async () => {
  await page.getByTestId('reader-back').click()
  await openBookByCard(page, bookId)
  await page.locator('[data-testid="txt-content"]').waitFor()
  await page.getByTestId('reader-settings').click()

  const toggle = page.getByTestId('reader-custom-typography')
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')

  for (let i = 0; i < 6; i++) {
    await page.locator('#reader-font-size').press('ArrowRight')
  }
  await expect(page.locator('#reader-font-size')).toHaveValue('24')

  await page.getByTestId('reader-back').click()
  await openBookByCard(page, bookId)
  await page.locator('[data-testid="txt-content"]').waitFor()
  await page.getByTestId('reader-settings').click()
  await expect(page.getByTestId('reader-custom-typography')).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await expect(page.locator('#reader-font-size')).toHaveValue('24')

  await page.getByTestId('reader-custom-typography').click()
  await expect(page.locator('#reader-font-size')).toHaveValue('18')
  await page.getByTestId('reader-settings').click()
})

test('saves typography defaults from the settings page', async () => {
  await page.getByTestId('reader-back').click()
  await page.getByTestId('nav-settings').click()

  await page.getByTestId('font-family-sans').click()
  await page.getByTestId('line-height-input').fill('2.1')
  await page.getByTestId('paragraph-spacing-input').fill('1.4')
  await page.getByTestId('page-margin-input').fill('24')
  await page.getByTestId('save-reading').click()

  const settings = await page.evaluate(() => window.electronAPI.getSettings())
  expect(settings).toMatchObject({
    fontFamily: 'sans',
    lineHeight: '2.1',
    paragraphSpacing: '1.4',
    pageMargin: '24',
  })
})
