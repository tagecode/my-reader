import { expect, test } from '@playwright/test'

import { isTxtChapterTitle } from '../../electron/services/txt'

test.describe('TXT chapter title detection', () => {
  test('recognizes common Chinese chapter headings', () => {
    expect(isTxtChapterTitle('第一章 初见')).toBe(true)
    expect(isTxtChapterTitle('第 12 回 风起')).toBe(true)
    expect(isTxtChapterTitle('第二卷：远方')).toBe(true)
    expect(isTxtChapterTitle('楔子')).toBe(true)
    expect(isTxtChapterTitle('番外 一')).toBe(true)
  })

  test('recognizes common English chapter headings', () => {
    expect(isTxtChapterTitle('Chapter 1')).toBe(true)
    expect(isTxtChapterTitle('CHAPTER IV The Sea')).toBe(true)
    expect(isTxtChapterTitle('Prologue')).toBe(false)
  })

  test('rejects body lines and normal prose', () => {
    expect(isTxtChapterTitle('第一章讲述了主人公的童年。')).toBe(false)
    expect(isTxtChapterTitle('今天天气很好。')).toBe(false)
    expect(isTxtChapterTitle('这是一段很长的正文，不应该被识别成章节标题。')).toBe(false)
    expect(isTxtChapterTitle('第一章')).toBe(true)
  })
})
