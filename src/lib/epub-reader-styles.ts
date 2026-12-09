import type { ReaderTypography } from '@/lib/reader-typography'
import { DEFAULT_READER_TYPOGRAPHY, readerFontStack } from '@/lib/reader-typography'

export type ReaderTheme = 'light' | 'sepia' | 'dark' | 'black'

function getThemeColors() {
  const style = getComputedStyle(document.documentElement)
  return {
    background: style.getPropertyValue('--background').trim() || 'white',
    foreground: style.getPropertyValue('--foreground').trim() || 'black',
  }
}

/** foliate-js 注入样式：夜间模式强制正文可读，并与应用主题色对齐 */
export function buildEpubReaderStyles(
  theme: ReaderTheme,
  typography: ReaderTypography = DEFAULT_READER_TYPOGRAPHY,
): string {
  const { background, foreground } = getThemeColors()
  const colorScheme = theme === 'dark' || theme === 'black' ? 'dark' : 'light'
  const fontStack = readerFontStack(typography.fontFamily)

  const darkTextOverrides =
    theme !== 'light'
      ? `
    body, p, div, span, li, dt, dd, h1, h2, h3, h4, h5, h6,
    td, th, blockquote, pre, figcaption, label, legend, em, strong, b, i {
      color: ${foreground} !important;
      background-color: transparent !important;
    }
    a:link {
      color: color-mix(in oklch, ${foreground} 80%, oklch(0.72 0.12 240)) !important;
    }
  `
      : ''

  return `
    @namespace epub "http://www.idpf.org/2007/ops";
    html {
      color-scheme: ${colorScheme};
      --theme-bg-color: ${background};
      background-color: ${background} !important;
    }
    body {
      background-color: transparent !important;
      font-family: ${fontStack} !important;
      line-height: ${typography.lineHeight} !important;
    }
    body, p, div, span, li, dt, dd, blockquote, td, th,
    h1, h2, h3, h4, h5, h6 {
      font-family: ${fontStack} !important;
    }
    p {
      margin-block-end: ${typography.paragraphSpacing}em !important;
      line-height: ${typography.lineHeight} !important;
    }
    ${darkTextOverrides}
  `
}

/** Comic pages are single images: center them on a dark matte, one page at a time. */
export function buildComicReaderStyles(): string {
  return `
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #14110f;
    }
    body {
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
    }
    img {
      display: block;
      max-width: 100% !important;
      max-height: 100% !important;
      width: auto !important;
      height: auto !important;
      object-fit: contain;
    }
  `
}
