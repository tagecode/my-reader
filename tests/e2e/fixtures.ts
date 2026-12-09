import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'
import iconv from 'iconv-lite'

/**
 * E2E 测试用书籍生成器。
 * 不提交二进制 fixture：测试运行时按需生成 EPUB / PDF，便于校验内容与版本。
 */

export function writeTxtFixture(
  dir: string,
  name = 'e2e-sample.txt',
  lines = 200,
): string {
  const text = Array.from(
    { length: lines },
    (_, i) =>
      `Line ${String(i + 1).padStart(3, '0')} e2e sample content for the reader`,
  ).join('\n')
  const filePath = path.join(dir, name)
  fs.writeFileSync(filePath, `${text}\n`, 'utf8')
  return filePath
}

/** 带中文章节标题的 TXT，用于验证 TXT 自动目录与章节书签。 */
export function writeChapteredTxtFixture(
  dir: string,
  name = 'e2e-chapters.txt',
): string {
  const chapterTitles = ['第一章 初见', '第二章 远行', '第三章 归途']
  const sections = chapterTitles.map((title) => {
    const body = Array.from(
      { length: 24 },
      (_, i) =>
        `${title} 第 ${i + 1} 段。这是一段用于滚动和章节定位的正文内容。`,
    ).join('\n\n')
    return `${title}\n\n${body}`
  })
  const text = `夜航测试\n\n${sections.join('\n\n')}\n`
  const filePath = path.join(dir, name)
  fs.writeFileSync(filePath, text, 'utf8')
  return filePath
}

/** GBK 编码的中文 TXT，用于验证编码自动识别与手动切换。 */
export function writeGbkTxtFixture(
  dir: string,
  name = 'e2e-gbk.txt',
  lines = 40,
): string {
  const text = Array.from(
    { length: lines },
    (_, i) => `GBK 中文行 ${String(i + 1).padStart(3, '0')} 编码测试内容`,
  ).join('\n')
  const filePath = path.join(dir, name)
  fs.writeFileSync(filePath, iconv.encode(`${text}\n`, 'gbk'))
  return filePath
}

export interface EpubFixtureOptions {
  /** 章节数，默认 2；≥50 时会触发目录搜索框。 */
  chapters?: number
}

export async function writeEpubFixture(
  dir: string,
  name = 'e2e-book.epub',
  options: EpubFixtureOptions = {},
): Promise<string> {
  const zip = new JSZip()
  const count = Math.max(1, options.chapters ?? 2)
  const titles =
    count === 2
      ? ['Chapter One', 'Chapter Two']
      : Array.from(
          { length: count },
          (_, i) => `Chapter ${String(i + 1).padStart(3, '0')}`,
        )

  // mimetype 必须是第一个条目且不压缩
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' })
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`,
  )

  const manifest = titles
    .map(
      (_, i) =>
        `    <item id="chapter${i + 1}" href="chapter${i + 1}.xhtml" media-type="application/xhtml+xml"/>`,
    )
    .join('\n')

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:e2e-epub-fixture-0001</dc:identifier>
    <dc:title>E2E EPUB Fixture</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
${manifest}
  </manifest>
  <spine>
${titles.map((_, i) => `    <itemref idref="chapter${i + 1}"/>`).join('\n')}
  </spine>
</package>
`,
  )

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <head><title>Contents</title></head>
  <body>
    <nav epub:type="toc" id="toc">
      <h1>Contents</h1>
      <ol>
${titles.map((title, i) => `        <li><a href="chapter${i + 1}.xhtml">${title}</a></li>`).join('\n')}
      </ol>
    </nav>
  </body>
</html>
`,
  )

  const chapter = (title: string, marker: string) => `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>${title}</title></head>
  <body>
    <h1>${title}</h1>
    ${Array.from(
      { length: 40 },
      (_, i) =>
        `<p>${marker} paragraph ${i + 1}. This paragraph exists so the reader has enough content to paginate and scroll.</p>`,
    ).join('\n    ')}
  </body>
</html>
`

  titles.forEach((title, i) => {
    zip.file(
      `OEBPS/chapter${i + 1}.xhtml`,
      chapter(title, `E2E EPUB CH${i + 1}`),
    )
  })

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    mimeType: 'application/epub+zip',
  })
  const filePath = path.join(dir, name)
  fs.writeFileSync(filePath, buffer)
  return filePath
}

export function writePdfFixture(
  dir: string,
  name = 'e2e-document.pdf',
  pageCount = 3,
): string {
  const objects: string[] = []
  const pageObjects: number[] = []

  const contentObject = (page: number) => {
    const stream = [
      'BT',
      '/F1 22 Tf',
      `72 ${780 - page * 10} Td`,
      `(E2E PDF Page ${page}) Tj`,
      'ET',
      '1 w',
      '72 700 m 523 700 l S',
    ].join('\n')
    return `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`
  }

  // 对象编号：1 Catalog、2 Pages、3 Font，之后每页占用两个对象
  const outlineBase = 3 + pageCount * 2
  const firstOutline = outlineBase + 1
  const secondOutline = outlineBase + 2
  const outlinesObj = outlineBase + 3
  objects[1] = `<< /Type /Catalog /Pages 2 0 R /Outlines ${outlinesObj} 0 R >>`
  objects[2] = ''
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'

  for (let page = 1; page <= pageCount; page += 1) {
    const pageObj = 3 + (page - 1) * 2 + 1
    const contentObj = pageObj + 1
    pageObjects.push(pageObj)
    objects[pageObj] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObj} 0 R >>`
    objects[contentObj] = contentObject(page)
  }
  objects[2] = `<< /Type /Pages /Kids [${pageObjects
    .map((n) => `${n} 0 R`)
    .join(' ')}] /Count ${pageCount} >>`

  objects[firstOutline] =
    `<< /Title (Chapter One) /Parent ${outlinesObj} 0 R /Next ${secondOutline} 0 R ` +
    `/Dest [${pageObjects[0]} 0 R /Fit] >>`
  objects[secondOutline] =
    `<< /Title (Chapter Three) /Parent ${outlinesObj} 0 R /Prev ${firstOutline} 0 R ` +
    `/Dest [${pageObjects[pageObjects.length - 1]} 0 R /Fit] >>`
  objects[outlinesObj] =
    `<< /Type /Outlines /First ${firstOutline} 0 R /Last ${secondOutline} 0 R /Count 2 >>`

  // objects 是稀疏数组且从 1 开始，length 恰好等于「最大对象号 + 1」
  const total = objects.length
  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []

  for (let i = 1; i < objects.length; i += 1) {
    const body = objects[i]
    if (!body) continue
    offsets[i] = Buffer.byteLength(pdf)
    pdf += `${i} 0 obj\n${body}\nendobj\n`
  }

  const xrefStart = Buffer.byteLength(pdf)
  pdf += `xref\n0 ${total}\n`
  pdf += '0000000000 65535 f \n'
  for (let i = 1; i < total; i += 1) {
    const offset = offsets[i] ?? 0
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`

  const filePath = path.join(dir, name)
  fs.writeFileSync(filePath, Buffer.from(pdf, 'latin1'))
  return filePath
}

export function writeFb2Fixture(
  dir: string,
  name = 'e2e-sample.fb2',
): string {
  const filePath = path.join(dir, name)
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0">
  <description>
    <title-info>
      <book-title>FB2 Sample</book-title>
      <author><first-name>Test</first-name><last-name>Author</last-name></author>
    </title-info>
  </description>
  <body>
    <section>
      <title><p>Chapter One</p></title>
      <p>FB2 chapter body text.</p>
    </section>
  </body>
</FictionBook>`
  fs.writeFileSync(filePath, xml, 'utf8')
  return filePath
}

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64',
)

export async function writeCbzFixture(
  dir: string,
  name = 'e2e-sample.cbz',
): Promise<string> {
  const filePath = path.join(dir, name)
  const zip = new JSZip()
  zip.file('page-001.png', ONE_PIXEL_PNG)
  zip.file('page-002.png', ONE_PIXEL_PNG)
  fs.writeFileSync(filePath, await zip.generateAsync({ type: 'nodebuffer' }))
  return filePath
}
