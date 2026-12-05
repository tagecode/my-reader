import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * 安装包冒烟：直接启动 electron-builder 的 win-unpacked 产物，
 * 验证打包后的应用能启动、能初始化数据库、版本号正确。
 * 需要先 `pnpm dist:win`；找不到产物时自动跳过（CI 的 Linux 作业即如此）。
 */

function findPackagedExecutable(): string | null {
  const unpackedDir = path.join(process.cwd(), 'release', 'win-unpacked')
  if (!fs.existsSync(unpackedDir)) return null
  const candidates = fs
    .readdirSync(unpackedDir)
    .filter((name) => name.toLowerCase().endsWith('.exe'))
    .filter((name) => !/^elevate\.exe$/i.test(name))
  const executable = candidates[0]
  return executable ? path.join(unpackedDir, executable) : null
}

const pkg = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'),
) as { version: string }

test.describe('My Reader packaged app', () => {
  let app: ElectronApplication
  let page: Page
  let dataDir: string

  test.beforeAll(async () => {
    const executablePath = findPackagedExecutable()
    test.skip(!executablePath, 'packaged app not built (run pnpm dist:win)')
    if (!executablePath) return

    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'myreader-packaged-'))

    const env: Record<string, string> = { MYREADER_TEST_DATA: dataDir }
    for (const [key, value] of Object.entries(process.env)) {
      if (value === undefined) continue
      if (key === 'ELECTRON_RUN_AS_NODE' || key === 'NODE_OPTIONS') continue
      env[key] = value
    }

    app = await electron.launch({
      executablePath,
      args: ['--lang=en-US'],
      env,
    })
    page = await app.firstWindow()
    await expect(page.locator('[data-testid="library-page"]')).toBeVisible({
      timeout: 30_000,
    })
  })

  test.afterAll(async () => {
    await app?.close()
    if (dataDir) {
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5 })
    }
  })

  test('packaged app starts with the expected version and data dir', async () => {
    const version = await app.evaluate(({ app: electronApp }) =>
      electronApp.getVersion(),
    )
    expect(version).toBe(pkg.version)

    const dataPath = await page.evaluate(async () => {
      const api = (
        window as unknown as { electronAPI: { getDataPath(): Promise<string> } }
      ).electronAPI
      return api.getDataPath()
    })
    expect(dataPath.startsWith(dataDir)).toBe(true)
    await expect(page.locator('[data-testid="library-empty"]')).toBeVisible()
  })
})
