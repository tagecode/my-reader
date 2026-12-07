export type AppPlatform = 'darwin' | 'win32' | 'linux' | 'web'

function detectPlatform(): AppPlatform {
  const platform = window.electronAPI?.platform
  if (platform === 'darwin' || platform === 'win32' || platform === 'linux') {
    return platform
  }
  return 'web'
}

export const appPlatform = detectPlatform()
export const isMac = appPlatform === 'darwin'
export const hasCustomWindowControls =
  appPlatform === 'win32' || appPlatform === 'linux'
