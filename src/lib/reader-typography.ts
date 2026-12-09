export type ReaderFontFamily = 'serif' | 'sans'

export const READER_FONT_STACKS: Record<ReaderFontFamily, string> = {
  serif:
    "'Noto Serif SC', 'Songti SC', 'STSong', 'SimSun', 'Noto Serif CJK SC', serif",
  sans: "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif",
}

export interface ReaderTypography {
  fontFamily: ReaderFontFamily
  lineHeight: number
  paragraphSpacing: number
  pageMargin: number
}

export const DEFAULT_READER_TYPOGRAPHY: ReaderTypography = {
  fontFamily: 'serif',
  lineHeight: 1.85,
  paragraphSpacing: 0.8,
  pageMargin: 0,
}

function numberSetting(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

export function getReaderTypography(
  settings: Record<string, string>,
): ReaderTypography {
  return {
    fontFamily: settings.fontFamily === 'sans' ? 'sans' : 'serif',
    lineHeight: numberSetting(
      settings.lineHeight,
      DEFAULT_READER_TYPOGRAPHY.lineHeight,
      1.3,
      2.6,
    ),
    paragraphSpacing: numberSetting(
      settings.paragraphSpacing,
      DEFAULT_READER_TYPOGRAPHY.paragraphSpacing,
      0,
      2,
    ),
    pageMargin: numberSetting(
      settings.pageMargin,
      DEFAULT_READER_TYPOGRAPHY.pageMargin,
      0,
      64,
    ),
  }
}

export function readerFontStack(fontFamily: ReaderFontFamily): string {
  return READER_FONT_STACKS[fontFamily]
}
