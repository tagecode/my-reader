import { useCallback, useEffect, useRef } from 'react'
import type { ReadingProgress } from '@/types/electron'

export interface ProgressPayload {
  position: Record<string, unknown>
  progressPercent: number
}

export function useReadingProgress(bookId: string | null) {
  const loadedRef = useRef(false)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** 防抖窗口内尚未落盘的最新进度；卸载/换书时用于兜底写入 */
  const pendingRef = useRef<ProgressPayload | null>(null)

  const loadProgress = useCallback(async (): Promise<ReadingProgress | null> => {
    if (!bookId || !window.electronAPI) return null
    const data = await window.electronAPI.getProgress(bookId)
    return data as ReadingProgress | null
  }, [bookId])

  const writeNow = useCallback(
    async (payload: ProgressPayload) => {
      if (!bookId || !window.electronAPI) return
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      pendingRef.current = null
      await window.electronAPI.saveProgress(
        bookId,
        payload.position,
        payload.progressPercent,
      )
    },
    [bookId],
  )

  const saveProgress = useCallback(
    (payload: ProgressPayload) => {
      if (!bookId || !window.electronAPI) return
      pendingRef.current = payload
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null
        pendingRef.current = null
        void window.electronAPI.saveProgress(
          bookId,
          payload.position,
          payload.progressPercent,
        )
      }, 400)
    },
    [bookId],
  )

  const saveProgressImmediate = useCallback(
    (payload: ProgressPayload) => writeNow(payload),
    [writeNow],
  )

  useEffect(() => {
    loadedRef.current = false
    return () => {
      // 卸载或切换书籍时，把 400ms 防抖窗口内未落盘的进度立即写入，避免丢失
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      const pending = pendingRef.current
      pendingRef.current = null
      if (!pending || !bookId || !window.electronAPI) return
      void window.electronAPI.saveProgress(
        bookId,
        pending.position,
        pending.progressPercent,
      )
    }
  }, [bookId])

  return {
    loadProgress,
    saveProgress,
    saveProgressImmediate,
    markLoaded: () => {
      loadedRef.current = true
    },
    isLoaded: () => loadedRef.current,
  }
}
