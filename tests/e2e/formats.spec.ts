import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeCbzFixture, writeFb2Fixture } from './fixtures'
import {
  cleanDataDir,
  createDataDir,
  epubFrameText,
  importPaths,
  launchApp,
} from './support'

test.describe.configure({ mode: 'serial' })

test.describe('additional book formats', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string

  test.beforeAll(async () => {
    dataDir = createDataDir('formats')
    const fb2 = writeFb2Fixture(dataDir)
    const cbz = await writeCbzFixture(dataDir)
    ;({ app, page } = await launchApp(dataDir))
    const result = await importPaths(page, [fb2, cbz])
    expect(result.errors).toEqual([])
    await page.reload()
  })

  test.afterAll(async () => {
    await app?.close()
    cleanDataDir(dataDir)
  })

  test('renders an FB2 book with its content', async () => {
    const card = page
      .getByTestId('library-books')
      .locator('[data-format="fb2"]')
    await expect(card).toHaveCount(1)
    await expect(card).toContainText('FB2 Sample')
    await expect(card).toContainText('Test Author')
    await card.getByTestId('book-read').click()
    await expect(page.getByTestId('epub-host')).toBeVisible({ timeout: 30_000 })
    await expect
      .poll(async () => await epubFrameText(page), { timeout: 30_000 })
      .toContain('FB2 chapter body text.')
    await expect(page.getByTestId('reader-subtitle')).toContainText('Chapter One')
  })

  test('renders a CBZ comic page', async () => {
    await page.getByTestId('reader-back').click()
    const card = page
      .getByTestId('library-books')
      .locator('[data-format="cbz"]')
    await expect(card).toHaveCount(1)
    await card.getByTestId('book-read').click()
    await expect(page.getByTestId('epub-host')).toBeVisible({ timeout: 30_000 })
    await expect
      .poll(
        async () => {
          for (const frame of page.frames()) {
            if (frame === page.mainFrame()) continue
            try {
              const width = await frame.evaluate(
                () => (document.querySelector('img') as HTMLImageElement | null)?.naturalWidth ?? 0,
              )
              if (width > 0) return width
            } catch {
              // frame may still be navigating
            }
          }
          return 0
        },
        { timeout: 30_000 },
      )
      .toBeGreaterThan(0)
    await expect(page.getByTestId('reader-subtitle')).toContainText('Page 1')
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('reader-subtitle')).toContainText('Page 2')
  })
})
