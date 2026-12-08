import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'

import { writeTxtFixture } from '../e2e/fixtures'
import { cleanDataDir, createDataDir, importPaths, launchApp } from '../e2e/support'

test.describe.configure({ mode: 'serial' })

let dataDir: string
let app: ElectronApplication
let page: Page
let bookId: string

test.beforeAll(async () => {
  dataDir = createDataDir('integration-metadata')
  const txtPath = writeTxtFixture(dataDir, 'metadata.txt')
  ;({ app, page } = await launchApp(dataDir))
  const result = await importPaths(page, [txtPath])
  expect(result.errors).toEqual([])
  bookId = result.imported[0]!
})

test.afterAll(async () => {
  await app?.close()
  cleanDataDir(dataDir)
})

test('updates title, author and description and persists them', async () => {
  const result = await page.evaluate(
    (id) =>
      window.electronAPI.updateBookMetadata(id, {
        title: '  夜航西飞  ',
        author: ' 柏瑞尔·马卡姆 ',
        description: '  一本关于飞行的回忆录。 ',
      }),
    bookId,
  )
  expect(result.ok).toBe(true)
  if (!result.ok) return
  expect(result.book.title).toBe('夜航西飞')
  expect(result.book.author).toBe('柏瑞尔·马卡姆')
  expect(result.book.description).toBe('一本关于飞行的回忆录。')

  await page.reload()
  const book = await page.evaluate(
    (id) => window.electronAPI.getBook(id),
    bookId,
  )
  expect(book?.title).toBe('夜航西飞')
  expect(book?.author).toBe('柏瑞尔·马卡姆')
  expect(book?.description).toBe('一本关于飞行的回忆录。')

  // 书库搜索覆盖简介
  const byDescription = await page.evaluate(() =>
    window.electronAPI.listBooks({ search: '回忆录' }),
  )
  expect(byDescription.map((entry) => entry.id)).toEqual([bookId])
})

test('rejects a blank title', async () => {
  const result = await page.evaluate(
    (id) =>
      window.electronAPI.updateBookMetadata(id, {
        title: '   ',
        author: null,
        description: null,
      }),
    bookId,
  )
  expect(result).toEqual({ ok: false, error: 'INVALID' })
})

test('adds, filters, renames and deletes tags', async () => {
  const assigned = await page.evaluate(
    (id) =>
      window.electronAPI.setBookTags(id, [
        '小说',
        ' Night ',
        '小说',
        '旅行',
      ]),
    bookId,
  )
  expect(assigned.ok).toBe(true)
  if (!assigned.ok) return
  expect(assigned.tags.map((tag) => tag.name).sort()).toEqual([
    'Night',
    '小说',
    '旅行',
  ])

  const tags = await page.evaluate(() => window.electronAPI.listTags())
  expect(tags.map((tag) => tag.name).sort()).toEqual([
    'Night',
    '小说',
    '旅行',
  ])
  const novel = tags.find((tag) => tag.name === '小说')!
  expect(novel.count).toBe(1)

  const filtered = await page.evaluate(
    (tagId) => window.electronAPI.listBooks({ tag: tagId }),
    novel.id,
  )
  expect(filtered.map((entry) => entry.id)).toEqual([bookId])

  const noMatch = await page.evaluate(async () => {
    const all = await window.electronAPI.listTags()
    const travel = all.find((tag) => tag.name === '旅行')!
    await window.electronAPI.setBookTags(
      (await window.electronAPI.listBooks())[0]!.id,
      [],
    )
    return window.electronAPI.listBooks({ tag: travel.id })
  })
  expect(noMatch).toEqual([])

  // 重新挂上标签，供后续重命名/删除使用
  await page.evaluate(
    (id) => window.electronAPI.setBookTags(id, ['小说', '旅行']),
    bookId,
  )

  const renamed = await page.evaluate(
    (tagId) => window.electronAPI.renameTag(tagId, ' 虚构 '),
    novel.id,
  )
  expect(renamed.ok).toBe(true)
  if (renamed.ok) expect(renamed.tag.name).toBe('虚构')

  const duplicate = await page.evaluate(async (tagId) => {
    const all = await window.electronAPI.listTags()
    const other = all.find((tag) => tag.name === '旅行')!
    return window.electronAPI.renameTag(tagId, other.name)
  }, novel.id)
  expect(duplicate).toEqual({ ok: false, error: 'DUPLICATE' })

  const deleted = await page.evaluate(
    (tagId) => window.electronAPI.deleteTag(tagId),
    novel.id,
  )
  expect(deleted.ok).toBe(true)

  const after = await page.evaluate(
    (id) => window.electronAPI.getBook(id),
    bookId,
  )
  expect(after?.tags?.map((tag) => tag.name)).toEqual(['旅行'])
})
