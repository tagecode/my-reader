import { generatePdfCoversForBooks } from '@/lib/generatePdfCovers'
import i18n from '@/lib/i18n'
import type {
  ImportBookError,
  ImportBooksResult,
  ImportErrorCode,
} from '@/types/electron'
import type { StatusVariant } from '@/components/ui/status-message'

const IMPORT_ERROR_KEYS: Record<ImportErrorCode, string> = {
  UNSUPPORTED_FORMAT: 'import.errors.unsupportedFormat',
  NOT_A_FILE: 'import.errors.notAFile',
  NOT_A_DIRECTORY: 'import.errors.notADirectory',
  DUPLICATE: 'import.errors.duplicate',
  UNKNOWN: 'import.errors.unknown',
}

/** 把主进程返回的错误码翻译成当前语言文案，避免主进程硬编码中文 */
export function formatImportError(error: ImportBookError): string {
  return i18n.t(IMPORT_ERROR_KEYS[error.code] ?? IMPORT_ERROR_KEYS.UNKNOWN)
}

export function formatImportFeedback(result: ImportBooksResult): {
  variant: StatusVariant
  title?: string
  message: string
  details: string[]
} | null {
  const { imported, errors } = result
  if (imported.length === 0 && errors.length === 0) return null

  const details = errors.map((e) =>
    i18n.t('import.fileError', {
      name: basename(e.path),
      error: formatImportError(e),
    }),
  )

  if (imported.length > 0 && errors.length === 0) {
    return {
      variant: 'success',
      message: i18n.t('import.success', { count: imported.length }),
      details: [],
    }
  }

  if (imported.length > 0 && errors.length > 0) {
    return {
      variant: 'warning',
      title: i18n.t('import.partialTitle', {
        imported: imported.length,
        failed: errors.length,
      }),
      message: i18n.t('import.partialMessage'),
      details,
    }
  }

  return {
    variant: 'error',
    title: i18n.t('import.failedTitle'),
    message:
      errors.length === 1
        ? formatImportError(errors[0])
        : i18n.t('import.allFailed', { count: errors.length }),
    details: errors.length > 1 ? details : [],
  }
}

function basename(filePath: string): string {
  const parts = filePath.replace(/\\/g, '/').split('/')
  return parts[parts.length - 1] || filePath
}

/** 导入文件并为首屏无封面的 PDF 生成缩略图 */
export async function importBookPaths(
  paths: string[],
): Promise<ImportBooksResult> {
  if (!window.electronAPI) {
    return {
      imported: [],
      errors: paths.map((p) => ({
        path: p,
        code: 'UNKNOWN' as const,
      })),
    }
  }

  const result = (await window.electronAPI.importPaths(
    paths,
  )) as ImportBooksResult

  if (result.imported.length > 0) {
    await generatePdfCoversForBooks(result.imported)
  }

  return result
}

export async function importFromDialog(): Promise<ImportBooksResult | null> {
  if (!window.electronAPI) return null
  const result = (await window.electronAPI.importDialog(
    i18n.t('import.dialogFilter'),
  )) as ImportBooksResult
  if (result.imported.length > 0) {
    await generatePdfCoversForBooks(result.imported)
  }
  return result
}

export async function importFolderFromDialog(): Promise<ImportBooksResult | null> {
  if (!window.electronAPI) return null
  const result = (await window.electronAPI.importFolderDialog(
    i18n.t('library.importFolderDialogFilter'),
  )) as ImportBooksResult
  if (result.imported.length > 0) {
    await generatePdfCoversForBooks(result.imported)
  }
  return result
}

export async function importFolderPath(
  folderPath: string,
): Promise<ImportBooksResult> {
  if (!window.electronAPI) {
    return { imported: [], errors: [{ path: folderPath, code: 'UNKNOWN' }] }
  }
  const result = (await window.electronAPI.importFolder(
    folderPath,
  )) as ImportBooksResult
  if (result.imported.length > 0) {
    await generatePdfCoversForBooks(result.imported)
  }
  return result
}
