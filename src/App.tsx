import { useCallback, useEffect } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { LibraryPage } from '@/pages/LibraryPage'
import { ReaderPage } from '@/pages/ReaderPage'
import { SettingsPage } from '@/pages/SettingsPage'
import {
  formatImportFeedback,
  importBookPaths,
} from '@/lib/importBooks'
import { useAppStore } from '@/stores/app-store'

function App() {
  const page = useAppStore((s) => s.page)
  const loadSettings = useAppStore((s) => s.loadSettings)
  const loadBooks = useAppStore((s) => s.loadBooks)
  const setImporting = useAppStore((s) => s.setImporting)
  const setPage = useAppStore((s) => s.setPage)
  const setCurrentBookId = useAppStore((s) => s.setCurrentBookId)

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const openPaths = useCallback(
    (paths: string[]) => {
      if (paths.length === 0) return
      setImporting(true)
      void importBookPaths(paths)
        .then(async (result) => {
          const feedback = formatImportFeedback(result)
          await loadBooks()
          if (feedback && result.imported.length > 0) {
            setCurrentBookId(result.imported[0]!)
            setPage('reader')
          }
        })
        .finally(() => setImporting(false))
    },
    [loadBooks, setImporting, setCurrentBookId, setPage],
  )

  // 运行期通过文件关联/第二实例打开
  useEffect(() => {
    if (!window.electronAPI?.onOpenFiles) return
    return window.electronAPI.onOpenFiles(openPaths)
  }, [openPaths])

  // 启动参数中的文件：主进程在渲染层订阅前就可能已排队，这里主动拉取
  useEffect(() => {
    if (!window.electronAPI?.consumeOpenFiles) return
    void window.electronAPI.consumeOpenFiles().then((paths) => {
      if (paths.length > 0) openPaths(paths)
    })
  }, [openPaths])

  return (
    <AppShell>
      {page === 'library' && <LibraryPage />}
      {page === 'reader' && <ReaderPage />}
      {page === 'settings' && <SettingsPage />}
    </AppShell>
  )
}

export default App
