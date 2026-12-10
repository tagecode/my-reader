import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)

/**
 * PDF.js factory URLs must end with `/`. `path.join()` uses backslashes on
 * Windows, which makes PDF.js throw `Invalid factory url` before parsing.
 */
export function toPdfjsFactoryUrl(dir: string): string {
  return `${dir.replaceAll('\\', '/').replace(/\/+$/, '')}/`
}

/** CMap and standard-font assets shipped with pdfjs-dist. */
export function getPdfjsAssetUrls(): {
  cMapUrl: string
  standardFontDataUrl: string
} {
  const root = path.dirname(require.resolve('pdfjs-dist/package.json'))
  return {
    cMapUrl: toPdfjsFactoryUrl(path.join(root, 'cmaps')),
    standardFontDataUrl: toPdfjsFactoryUrl(path.join(root, 'standard_fonts')),
  }
}
