import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeTxtFixture } from './fixtures'
import {
  cleanDataDir,
  createDataDir,
  importPaths,
  launchApp,
  libraryCards,
} from './support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page

test.beforeAll(async () => {
  dataDir = createDataDir('e2e-p2-library')
  const txtPath = writeTxtFixture(dataDir, 'p2-library.txt')
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath])
  expect(result.errors).toEqual([])
  await page.reload()
  await page.getByTestId('library-page').waitFor()
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('edits metadata and tags from the library', async () => {
  await expect(libraryCards(page)).toHaveCount(1)
  await page.getByTestId('book-edit').click()
  await expect(page.getByTestId('edit-book-dialog')).toBeVisible()

  await page.getByTestId('edit-title').fill('夜航西飞')
  await page.getByTestId('edit-author').fill('柏瑞尔·马卡姆')
  await page.getByTestId('edit-description').fill('一本关于飞行的回忆录。')

  const tagInput = page.getByTestId('edit-tag-input')
  await tagInput.fill('小说')
  await tagInput.press('Enter')
  await tagInput.fill('夜读')
  await tagInput.press('Enter')
  await expect(page.getByText('小说', { exact: true })).toBeVisible()
  await expect(page.getByText('夜读', { exact: true })).toBeVisible()

  await page.getByTestId('edit-save').click()
  await expect(page.getByTestId('edit-book-dialog')).toHaveCount(0)

  const card = libraryCards(page).first()
  await expect(card).toContainText('夜航西飞')
  await expect(card).toContainText('柏瑞尔·马卡姆')
  await expect(card).toContainText('小说')
  await expect(card).toContainText('夜读')

  await page.reload()
  await page.getByTestId('library-page').waitFor()
  await expect(libraryCards(page).first()).toContainText('夜航西飞')
  await expect(libraryCards(page).first()).toContainText('小说')
})

test('filters the shelf by tag and manages tags', async () => {
  await page.getByTestId('library-tag').click()
  await page.getByRole('menuitemradio', { name: /小说/ }).click()
  await expect(libraryCards(page)).toHaveCount(1)
  await expect(page.getByTestId('recent-section')).toHaveCount(0)

  await page.getByTestId('tag-manage-button').click()
  const manager = page.getByTestId('tag-manager')
  await expect(manager).toBeVisible()

  const novelRow = manager
    .locator('[data-testid^="tag-row-"]')
    .filter({ hasText: '小说' })
  await novelRow.locator('button[data-testid^="tag-rename-"]').click()
  const renameInput = manager.locator('input[data-testid^="tag-rename-input-"]')
  await renameInput.fill('虚构')
  await manager.locator('button[data-testid^="tag-rename-save-"]').click()
  await expect(manager).toContainText('虚构')
  await expect(manager).not.toContainText('小说')

  const readingRow = manager
    .locator('[data-testid^="tag-row-"]')
    .filter({ hasText: '夜读' })
  await readingRow.locator('button[data-testid^="tag-delete-"]').click()
  await readingRow.locator('button[data-testid^="tag-delete-confirm-"]').click()
  await expect(manager).not.toContainText('夜读')

  await page.keyboard.press('Escape')
  await expect(libraryCards(page).first()).toContainText('虚构')
  await expect(libraryCards(page).first()).not.toContainText('小说')
})

test('offers folder import and keeps the file import button', async () => {
  await expect(page.getByTestId('import-folder-button')).toBeVisible()
  await expect(page.getByTestId('import-button')).toBeVisible()
})
