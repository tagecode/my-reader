import { expect, test } from '@playwright/test'

import {
  buildFtsMatch,
  makeSnippet,
  tokenizeForIndex,
  tokenizeQuery,
} from '../../electron/services/search-tokens'

test('indexes Chinese as unigrams and adjacent bigrams', () => {
  const tokens = tokenizeForIndex('夜航西飞').split(' ')
  expect(tokens).toEqual(['夜', '夜航', '航', '航西', '西', '西飞', '飞'])
})

test('queries Chinese with bigrams but keeps single-character search', () => {
  expect(tokenizeQuery('没有名字')).toEqual(['没有', '有名', '名字'])
  expect(tokenizeQuery('湖')).toEqual(['湖'])
  expect(tokenizeQuery('EBUB 阅读')).toEqual(['ebub', '阅读'])
})

test('builds an AND match and escapes quotes', () => {
  expect(buildFtsMatch('   ')).toBeNull()
  expect(buildFtsMatch('夜航 西飞')).toContain('"夜航"')
  expect(buildFtsMatch('a"b')).toBe('"a" AND "b"')
})

test('extracts a snippet around the matched phrase', () => {
  const snippet = makeSnippet(
    '他在夜里越过一片没有名字的湖，远处的海岸线像一条旧书脊。',
    '没有名字',
  )
  expect(snippet).toContain('没有名字')
  expect(snippet.length).toBeLessThan(200)
})
