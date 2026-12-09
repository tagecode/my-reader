import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron'
import type { IpcMainEvent } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { closeDatabase } from './db/index'
import { registerIpcHandlers } from './ipc/handlers'
import { indexMissingBooks } from './services/search-index'
import {
  registerLocalFileProtocol,
  setupLocalFileProtocol,
} from './protocol'
import { registerUpdaterIpc, scheduleStartupUpdateCheck } from './updater'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

process.env.DIST = path.join(__dirname, '../dist')
process.env.VITE_PUBLIC = app.isPackaged
  ? process.env.DIST
  : path.join(process.env.DIST, '../public')

let mainWindow: BrowserWindow | null = null
const pendingOpenFiles: string[] = []

registerLocalFileProtocol()

function resolveWindowIcon(): string | undefined {
  const candidates = [
    path.join(__dirname, '../build/icon.png'),
    path.join(__dirname, '../build/icon.icns'),
    path.join(__dirname, '../build/icon.ico'),
  ]
  return candidates.find((p) => fs.existsSync(p))
}

function createWindow(): void {
  const iconPath = resolveWindowIcon()
  const isMac = process.platform === 'darwin'
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'My Reader',
    // 全平台统一为无边框窗口：macOS 保留原生红绿灯，Windows/Linux 使用自绘窗口按钮。
    ...(isMac
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 16, y: 15 } }
      : { frame: false }),
    backgroundColor: '#F6F0E7',
    show: false,
    autoHideMenuBar: true,
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  const emitMaximizedState = () => {
    mainWindow?.webContents.send('app:windowMaximizedChanged', mainWindow.isMaximized())
  }
  mainWindow.on('maximize', emitMaximizedState)
  mainWindow.on('unmaximize', emitMaximizedState)

  // Win/Linux：彻底隐藏窗口内菜单栏（Alt 也不会弹出）
  mainWindow.setMenu(null)
  if (!isMac) {
    mainWindow.setMenuBarVisibility(false)
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  } else {
    mainWindow.loadFile(path.join(process.env.DIST!, 'index.html'))
  }
}

function registerWindowHandlers(): void {
  const windowFrom = (event: IpcMainEvent) =>
    BrowserWindow.fromWebContents(event.sender) ?? mainWindow

  ipcMain.on('window:minimize', (event) => windowFrom(event)?.minimize())
  ipcMain.on('window:close', (event) => windowFrom(event)?.close())
  ipcMain.on('window:toggleMaximize', (event) => {
    const win = windowFrom(event)
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })
  ipcMain.handle('window:isMaximized', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return win?.isMaximized() ?? false
  })
}

function sendOpenFiles(paths: string[]) {
  if (!mainWindow) return
  // 渲染层尚未订阅时先排队，由 app:consumeOpenFiles 拉取，避免消息丢失
  if (mainWindow.webContents.isLoading()) {
    pendingOpenFiles.push(...paths)
    return
  }
  mainWindow.webContents.send('app:openFiles', paths)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
    const paths = argv.filter((a) => /\.(epub|txt|pdf)$/i.test(a))
    if (paths.length > 0) sendOpenFiles(paths)
  })

  app.whenReady().then(() => {
    // macOS 保留系统菜单栏区域但清空应用菜单；Win/Linux 移除菜单栏
    Menu.setApplicationMenu(null)

    setupLocalFileProtocol()
    registerWindowHandlers()
    registerIpcHandlers()
  void indexMissingBooks().catch(() => {
    // 索引失败不应阻塞启动；搜索面板会显示当前进度。
  })
    registerUpdaterIpc()
    createWindow()

    // 渲染层挂载后主动拉取启动参数中的文件：webContents.send 可能早于 React effect 订阅
    ipcMain.handle('app:consumeOpenFiles', () => pendingOpenFiles.splice(0))

    scheduleStartupUpdateCheck()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      }
    })
  })
}

app.on('open-file', (event, filePath) => {
  event.preventDefault()
  if (mainWindow?.webContents.isLoading()) {
    pendingOpenFiles.push(filePath)
  } else {
    sendOpenFiles([filePath])
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  closeDatabase()
})

// 直接以文件参数启动时（含 macOS 命令行启动）排队打开
const startupFileArg = process.argv.find((a) => /\.(epub|txt|pdf)$/i.test(a))
if (startupFileArg) pendingOpenFiles.push(startupFileArg)
