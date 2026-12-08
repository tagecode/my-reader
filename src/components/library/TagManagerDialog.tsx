import { useState } from 'react'
import {
  CheckIcon,
  PencilIcon,
  TagIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { TagWithCount } from '@/types/electron'

interface TagManagerDialogProps {
  open: boolean
  tags: TagWithCount[]
  onOpenChange: (open: boolean) => void
  onChanged: () => Promise<void>
}

export function TagManagerDialog({
  open,
  tags,
  onOpenChange,
  onChanged,
}: TagManagerDialogProps) {
  const { t } = useTranslation()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)


  const handleRename = async (id: string) => {
    if (!editingName.trim()) return
    setBusy(true)
    setError(null)
    try {
      const result = await window.electronAPI.renameTag(id, editingName)
      if (!result.ok) {
        setError(
          result.error === 'DUPLICATE'
            ? t('library.tagExists')
            : t('library.saveFailed'),
        )
        return
      }
      setEditingId(null)
      await onChanged()
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (id: string) => {
    setBusy(true)
    setError(null)
    try {
      const result = await window.electronAPI.deleteTag(id)
      if (!result.ok) {
        setError(t('library.saveFailed'))
        return
      }
      setDeletingId(null)
      await onChanged()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent data-testid="tag-manager" className="max-w-[30rem]">
        <DialogHeader>
          <DialogTitle>{t('library.tagsTitle')}</DialogTitle>
          <DialogDescription>{t('library.tagsDescription')}</DialogDescription>
        </DialogHeader>

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}

        <div className="mt-4 flex max-h-[22rem] flex-col gap-1.5 overflow-y-auto pr-1">
          {tags.length === 0 && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border/70 py-10 text-center">
              <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <TagIcon className="size-4" strokeWidth={1.8} />
              </span>
              <p className="max-w-[18rem] text-xs leading-relaxed text-muted-foreground">
                {t('library.tagsEmpty')}
              </p>
            </div>
          )}

          {tags.map((tag) => (
            <div
              key={tag.id}
              data-testid={`tag-row-${tag.id}`}
              className={cn(
                'flex items-center gap-2 rounded-xl border border-transparent px-2.5 py-2',
                'transition-colors hover:border-border/60 hover:bg-muted/40',
              )}
            >
              {editingId === tag.id ? (
                <>
                  <Input
                    autoFocus
                    data-testid={`tag-rename-input-${tag.id}`}
                    value={editingName}
                    onChange={(event) => setEditingName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void handleRename(tag.id)
                      if (event.key === 'Escape') setEditingId(null)
                    }}
                    className="h-8 flex-1"
                    maxLength={32}
                  />
                  <Button
                    size="icon"
                    className="size-7 rounded-lg"
                    data-testid={`tag-rename-save-${tag.id}`}
                    aria-label={t('library.saveChanges')}
                    disabled={busy}
                    onClick={() => void handleRename(tag.id)}
                  >
                    <CheckIcon className="size-3.5" strokeWidth={2.2} />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7 rounded-lg"
                    aria-label={t('common.cancel')}
                    onClick={() => setEditingId(null)}
                  >
                    <XIcon className="size-3.5" />
                  </Button>
                </>
              ) : (
                <>
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/8 text-primary">
                    <TagIcon className="size-3.5" strokeWidth={1.8} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium">{tag.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {t('library.tagCount', { count: tag.count })}
                    </p>
                  </div>

                  {deletingId === tag.id ? (
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-7 rounded-lg px-2 text-[10px]"
                        data-testid={`tag-delete-confirm-${tag.id}`}
                        disabled={busy}
                        onClick={() => void handleDelete(tag.id)}
                      >
                        {t('common.remove')}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7 rounded-lg"
                        aria-label={t('common.cancel')}
                        onClick={() => setDeletingId(null)}
                      >
                        <XIcon className="size-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-0.5">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7 rounded-lg text-muted-foreground"
                        data-testid={`tag-rename-${tag.id}`}
                        aria-label={t('library.renameTag', { name: tag.name })}
                        onClick={() => {
                          setEditingId(tag.id)
                          setEditingName(tag.name)
                          setDeletingId(null)
                          setError(null)
                        }}
                      >
                        <PencilIcon className="size-3" strokeWidth={1.8} />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7 rounded-lg text-muted-foreground hover:text-destructive"
                        data-testid={`tag-delete-${tag.id}`}
                        aria-label={t('library.deleteTag', { name: tag.name })}
                        onClick={() => {
                          setDeletingId(tag.id)
                          setEditingId(null)
                          setError(null)
                        }}
                      >
                        <Trash2Icon className="size-3" strokeWidth={1.8} />
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>

        {deletingId && (
          <p className="mt-3 text-[10px] leading-relaxed text-destructive/80">
            {t('library.deleteTagDescription', {
              name: tags.find((tag) => tag.id === deletingId)?.name ?? '',
              count: tags.find((tag) => tag.id === deletingId)?.count ?? 0,
            })}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
