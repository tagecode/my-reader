const CJK = /[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/

function isCjk(char: string): boolean {
  return CJK.test(char)
}

function pushLatin(tokens: string[], run: string): void {
  const word = run.toLowerCase()
  if (word.length > 0) tokens.push(word)
}

/**
 * 为 FTS5 生成索引 token：中文按「单字 + 相邻双字」切分，
 * 拉丁文/数字按词切分。双字保证短语精度，单字允许单字查询。
 */
export function tokenizeForIndex(text: string): string {
  const tokens: string[] = []
  const normalized = text.normalize('NFKC')
  let latin = ''
  let previousCjk = ''

  const flushLatin = () => {
    pushLatin(tokens, latin)
    latin = ''
  }

  for (const char of normalized) {
    if (isCjk(char)) {
      flushLatin()
      if (previousCjk) tokens.push(previousCjk + char)
      tokens.push(char)
      previousCjk = char
      continue
    }
    previousCjk = ''
    if (/[\p{L}\p{N}]/u.test(char)) {
      latin += char
    } else {
      flushLatin()
    }
  }
  flushLatin()
  return tokens.join(' ')
}

/** 查询 token：中文优先双字，单字查询保留单字；拉丁按词。 */
export function tokenizeQuery(query: string): string[] {
  const normalized = query.normalize('NFKC').trim()
  if (!normalized) return []
  const tokens: string[] = []
  let latin = ''
  let cjkRun: string[] = []

  const flushCjk = () => {
    if (cjkRun.length === 0) return
    if (cjkRun.length === 1) {
      tokens.push(cjkRun[0]!)
    } else {
      for (let i = 0; i < cjkRun.length - 1; i++) {
        tokens.push(cjkRun[i]! + cjkRun[i + 1]!)
      }
    }
    cjkRun = []
  }
  const flushLatin = () => {
    pushLatin(tokens, latin)
    latin = ''
  }

  for (const char of normalized) {
    if (isCjk(char)) {
      flushLatin()
      cjkRun.push(char)
      continue
    }
    flushCjk()
    if (/[\p{L}\p{N}]/u.test(char)) {
      latin += char
    } else {
      flushLatin()
    }
  }
  flushCjk()
  flushLatin()
  return [...new Set(tokens)]
}

export function buildFtsMatch(query: string): string | null {
  const tokens = tokenizeQuery(query)
  if (tokens.length === 0) return null
  return tokens.map((token) => `"${token.replaceAll('"', '""')}"`).join(' AND ')
}

export function makeSnippet(
  body: string,
  query: string,
  radius = 70,
): string {
  const clean = body.replace(/\s+/g, ' ').trim()
  if (clean.length === 0) return ''
  const needle = query.trim().slice(0, 40)
  const index = needle ? clean.toLocaleLowerCase().indexOf(needle.toLocaleLowerCase()) : -1
  if (index < 0) return clean.slice(0, radius * 2).trim()
  const start = Math.max(0, index - radius)
  const end = Math.min(clean.length, index + needle.length + radius)
  return `${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`
}
