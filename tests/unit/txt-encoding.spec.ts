import { expect, test } from '@playwright/test'
import iconv from 'iconv-lite'

import {
  TXT_ENCODINGS,
  decodeTxtBuffer,
  detectTxtEncoding,
} from '../../src/lib/txt-encoding'

const CHINESE = '中文编码测试：这是一段用于自动识别编码的长文本。'.repeat(40)
const TRADITIONAL = '繁體中文編碼測試：這是一段用於自動識別編碼的長文本。'.repeat(40)

test.describe('TXT_ENCODINGS', () => {
  test('offers the six supported encodings', () => {
    expect(TXT_ENCODINGS).toEqual([
      'UTF-8',
      'GBK',
      'GB18030',
      'Big5',
      'UTF-16LE',
      'UTF-16BE',
    ])
  })
})

test.describe('decodeTxtBuffer', () => {
  test('decodes GBK', () => {
    const buffer = iconv.encode(CHINESE, 'gbk')
    expect(decodeTxtBuffer(buffer, 'GBK')).toBe(CHINESE)
  })

  test('decodes GB18030', () => {
    const buffer = iconv.encode(CHINESE, 'gb18030')
    expect(decodeTxtBuffer(buffer, 'GB18030')).toBe(CHINESE)
  })

  test('decodes Big5', () => {
    const buffer = iconv.encode(TRADITIONAL, 'big5')
    expect(decodeTxtBuffer(buffer, 'Big5')).toBe(TRADITIONAL)
  })

  test('decodes UTF-8 by default and for unknown encodings', () => {
    const buffer = Buffer.from(CHINESE, 'utf8')
    expect(decodeTxtBuffer(buffer, 'UTF-8')).toBe(CHINESE)
    expect(decodeTxtBuffer(buffer, 'NOT-A-REAL-ENCODING')).toBe(CHINESE)
  })
})

test.describe('detectTxtEncoding', () => {
  test('detects plain UTF-8 text', () => {
    expect(detectTxtEncoding(Buffer.from('plain ascii text '.repeat(50), 'utf8'))).toBe(
      'UTF-8',
    )
    expect(detectTxtEncoding(Buffer.from(CHINESE, 'utf8'))).toBe('UTF-8')
  })

  test('detects GBK text as a GB family encoding', () => {
    const detected = detectTxtEncoding(iconv.encode(CHINESE, 'gbk'))
    expect(['GBK', 'GB18030']).toContain(detected)
  })

  test('only samples the first 64 KB', () => {
    const head = Buffer.from('a'.repeat(70 * 1024), 'utf8')
    const tail = iconv.encode(CHINESE, 'gbk')
    const buffer = Buffer.concat([head, tail])
    // 前 70 KB 全是 ascii，因此抽样结果应为 UTF-8（不因尾部 GBK 而改变）
    expect(detectTxtEncoding(buffer)).toBe('UTF-8')
  })
})
