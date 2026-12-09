import fs from 'node:fs/promises'

export interface Fb2Metadata {
  title: string | null
  author: string | null
}

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function firstTag(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'))
  if (!match?.[1]) return null
  return decodeXml(match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()) || null
}

export async function extractFb2Metadata(filePath: string): Promise<Fb2Metadata> {
  const xml = await fs.readFile(filePath, 'utf8')
  const description = xml.match(/<description[\s\S]*?<\/description>/i)?.[0] ?? xml
  const title = firstTag(description, 'book-title')
  const first = firstTag(description, 'first-name')
  const last = firstTag(description, 'last-name')
  const nickname = firstTag(description, 'nickname')
  const author = [first, last].filter(Boolean).join(' ') || nickname
  return { title, author }
}
