import { app, BrowserWindow, ipcMain } from 'electron'
import type { AppUpdater, UpdateInfo } from 'electron-updater'

export type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'unsupported'

export type UpdateUnsupportedReason = 'dev' | 'portable' | 'platform'

export interface UpdateStatus {
  state: UpdateState
  currentVersion: string
  version?: string
  percent?: number
  message?: string
  reason?: UpdateUnsupportedReason
}

let currentStatus: UpdateStatus = {
  state: 'idle',
  currentVersion: '',
}

let updater: AppUpdater | null = null
let loadPromise: Promise<AppUpdater | null> | null = null

function broadcast(patch: Partial<UpdateStatus>): UpdateStatus {
  currentStatus = {
    ...currentStatus,
    ...patch,
    currentVersion: app.getVersion(),
  }
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('updater:status', currentStatus)
    }
  }
  return currentStatus
}

/**
 * 无法自动更新的场景：
 * - dev：未打包（含 E2E 的 dist-electron 启动）
 * - portable：Windows 绿色版由临时目录解压运行，更新后无法替换自身
 * - platform：目前只对 Windows 安装版启用自动更新——
 *   macOS 当前构建未签名，Squirrel 无法校验更新；
 *   Linux 的 AppImage/deb 由多个 CI 任务产出，latest-linux.yml 会互相覆盖，
 *   暂不通过 electron-updater 分发，请手动下载新版本。
 */
export function getUnsupportedReason(): UpdateUnsupportedReason | null {
  if (!app.isPackaged) return 'dev'
  if (process.env.PORTABLE_EXECUTABLE_DIR) return 'portable'
  if (process.platform !== 'win32') return 'platform'
  return null
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function attachListeners(instance: AppUpdater): void {
  instance.autoDownload = false
  instance.autoInstallOnAppQuit = true
  instance.logger = {
    info: (...args: unknown[]) => console.info('[updater]', ...args),
    warn: (...args: unknown[]) => console.warn('[updater]', ...args),
    error: (...args: unknown[]) => console.error('[updater]', ...args),
    debug: () => {},
  }

  instance.on('checking-for-update', () => {
    broadcast({ state: 'checking', message: undefined })
  })
  instance.on('update-available', (info: UpdateInfo) => {
    broadcast({ state: 'available', version: info.version, message: undefined })
  })
  instance.on('update-not-available', (info: UpdateInfo) => {
    broadcast({ state: 'not-available', version: info.version })
  })
  instance.on('download-progress', (progress) => {
    broadcast({ state: 'downloading', percent: Math.round(progress.percent) })
  })
  instance.on('update-downloaded', (info: UpdateInfo) => {
    broadcast({ state: 'downloaded', version: info.version, percent: 100 })
  })
  instance.on('error', (error: Error) => {
    broadcast({ state: 'error', message: describeError(error) })
  })
}

async function loadUpdater(): Promise<AppUpdater | null> {
  if (updater) return updater
  loadPromise ??= (async () => {
    try {
      const loaded = (await import('electron-updater')) as unknown as {
        autoUpdater?: AppUpdater
        default?: { autoUpdater?: AppUpdater }
      }
      const instance = loaded.autoUpdater ?? loaded.default?.autoUpdater
      if (!instance) return null
      attachListeners(instance)
      updater = instance
      return instance
    } catch (error) {
      broadcast({ state: 'error', message: describeError(error) })
      return null
    }
  })()
  return loadPromise
}

export function getUpdateStatus(): UpdateStatus {
  return { ...currentStatus, currentVersion: app.getVersion() }
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  const reason = getUnsupportedReason()
  if (reason) {
    return broadcast({ state: 'unsupported', reason, message: undefined })
  }

  const instance = await loadUpdater()
  if (!instance) {
    return broadcast({ state: 'unsupported', reason: 'platform' })
  }

  broadcast({ state: 'checking', message: undefined, percent: undefined })
  try {
    await instance.checkForUpdates()
  } catch (error) {
    return broadcast({ state: 'error', message: describeError(error) })
  }
  return getUpdateStatus()
}

export async function downloadUpdate(): Promise<UpdateStatus> {
  if (!updater || currentStatus.state !== 'available') {
    return getUpdateStatus()
  }
  broadcast({ state: 'downloading', percent: 0 })
  try {
    await updater.downloadUpdate()
  } catch (error) {
    return broadcast({ state: 'error', message: describeError(error) })
  }
  return getUpdateStatus()
}

export async function installUpdate(): Promise<boolean> {
  if (!updater || currentStatus.state !== 'downloaded') return false
  const instance = updater
  // 让渲染层有机会把最后一笔阅读进度写入数据库后再退出
  setTimeout(() => {
    instance.quitAndInstall(false, true)
  }, 500)
  return true
}

export function registerUpdaterIpc(): void {
  ipcMain.handle('updater:getStatus', () => getUpdateStatus())
  ipcMain.handle('updater:check', () => checkForUpdates())
  ipcMain.handle('updater:download', () => downloadUpdate())
  ipcMain.handle('updater:install', () => installUpdate())
}

/** 打包版启动后延迟检查一次更新；E2E 数据目录下跳过，避免测试访问网络 */
export function scheduleStartupUpdateCheck(delayMs = 15_000): void {
  if (getUnsupportedReason()) return
  if (process.env.MYREADER_TEST_DATA) return
  const timer = setTimeout(() => {
    void checkForUpdates()
  }, delayMs)
  timer.unref()
}
