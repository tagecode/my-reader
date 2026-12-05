import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writePdfFixture } from './fixtures'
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
  dataDir = createDataDir('e2e-pdf-interactions')
  const pdfPath = writePdfFixture(dataDir, 'interactions.pdf', 3)
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [pdfPath])
  bookId = result.imported[0]!
  await page.reload()
  await page.locator('[data-testid="library-page"]').waitFor()
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test.beforeEach(async () => {
  if ((await page.getByTestId('pdf-scroll').count()) === 0) {
    await openBookByCard(page, bookId)
    await expect(page.getByTestId('pdf-page-total')).toContainText('3')
  }
})

test('keyboard navigation moves between pages', async () => {
  await page.getByTestId('pdf-scroll').click({ position: { x: 40, y: 40 } })

  await page.keyboard.press('End')
  await expect(page.getByTestId('reader-subtitle')).toContainText('Page 3')

  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('reader-subtitle')).toContainText('Page 2')

  await page.keyboard.press('Home')
  await expect(page.getByTestId('reader-subtitle')).toContainText('Page 1')
})

test('ctrl + wheel zooms the page', async () => {
  const zoom = page.getByTestId('pdf-zoom')
  await expect(zoom).toHaveText('120%')

  await page.getByTestId('pdf-scroll').hover()
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -120)
  await page.keyboard.up('Control')

  await expect
    .poll(async () => Number((await zoom.innerText()).replace('%', '')))
    .toBeGreaterThan(120)
})
