import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'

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

export async function writeEpubFixture(
  dir: string,
  name = 'e2e-book.epub',
): Promise<string> {
  const zip = new JSZip()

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
    <item id="chapter1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="chapter2" href="chapter2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="chapter1"/>
    <itemref idref="chapter2"/>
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
        <li><a href="chapter1.xhtml">Chapter One</a></li>
        <li><a href="chapter2.xhtml">Chapter Two</a></li>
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

  zip.file('OEBPS/chapter1.xhtml', chapter('Chapter One', 'E2E EPUB CH1'))
  zip.file('OEBPS/chapter2.xhtml', chapter('Chapter Two', 'E2E EPUB CH2'))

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
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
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
