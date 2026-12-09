export function toMyReaderUrl(filePath: string): string {
  const name = filePath.split(/[\\/]/).pop() ?? 'book'
  return `myreader://open/${encodeURIComponent(name)}?path=${encodeURIComponent(filePath)}`
}
