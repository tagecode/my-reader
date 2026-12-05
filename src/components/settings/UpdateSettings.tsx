import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { UpdateStatus } from '@/types/electron'

export function UpdateSettings() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const api = window.electronAPI
    if (!api) return
    let active = true
    void api.getUpdateStatus().then((next) => {
      if (active) setStatus(next)
    })
    const off = api.onUpdateStatus((next) => setStatus(next))
    return () => {
      active = false
      off()
    }
  }, [])

  const run = async (action: () => Promise<UpdateStatus>) => {
    setBusy(true)
    try {
      setStatus(await action())
    } finally {
      setBusy(false)
    }
  }

  const state = status?.state ?? 'idle'
  const downloading = state === 'downloading'
  const checkDisabled =
    busy || state === 'checking' || downloading || state === 'unsupported'

  const message = (() => {
    switch (state) {
      case 'unsupported':
        return status?.reason === 'portable'
          ? t('settings.updatesPortable')
          : t('settings.updatesUnsupported')
      case 'checking':
        return t('settings.updatesChecking')
      case 'available':
        return t('settings.updatesAvailable', { version: status?.version ?? '' })
      case 'not-available':
        return t('settings.updatesNotAvailable')
      case 'downloading':
        return t('settings.updatesDownloading', {
          percent: status?.percent ?? 0,
        })
      case 'downloaded':
        return t('settings.updatesDownloaded', {
          version: status?.version ?? '',
        })
      case 'error':
        return t('settings.updatesError', { message: status?.message ?? '' })
      default:
        return t('settings.updatesIdle')
    }
  })()

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('settings.updatesTitle')}</CardTitle>
        <CardDescription>{t('settings.updatesDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">
            {t('settings.updatesCurrentVersion', {
              version: status?.currentVersion || '—',
            })}
          </span>
          <span
            data-testid="update-status"
            data-state={state}
            data-reason={status?.reason ?? ''}
            role="status"
          >
            {message}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            data-testid="update-check"
            disabled={checkDisabled}
            onClick={() =>
              void run(() => window.electronAPI.checkForUpdates())
            }
          >
            {t('settings.updatesCheck')}
          </Button>
          {state === 'available' && (
            <Button
              variant="outline"
              data-testid="update-download"
              onClick={() =>
                void run(() => window.electronAPI.downloadUpdate())
              }
            >
              {t('settings.updatesDownload')}
            </Button>
          )}
          {state === 'downloaded' && (
            <Button
              data-testid="update-install"
              onClick={() => {
                void window.electronAPI.installUpdate()
              }}
            >
              {t('settings.updatesInstall')}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
