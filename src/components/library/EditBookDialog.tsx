import { useRef, useState } from 'react'
import { ImagePlusIcon, PlusIcon, TagIcon, XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BookCover } from '@/components/library/BookCover'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { Book, TagWithCount } from '@/types/electron'

interface EditBookDialogProps {
  book: Book | null
  allTags: TagWithCount[]
  onOpenChange: (open: boolean) => void
  onSaved: () => Promise<void>
}

async function compressCover(
  file: File,
): Promise<{ bytes: Uint8Array; dataUrl: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('INVALID_IMAGE')
  }
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1200 / bitmap.width, 1800 / bitmap.height)
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('INVALID_IMAGE')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const dataUrl = canvas.toDataURL('image/jpeg', 0.86)
  const response = await fetch(dataUrl)
  return {
    bytes: new Uint8Array(await response.arrayBuffer()),
    dataUrl,
  }
}

export function EditBookDialog({
  book,
  allTags,
  onOpenChange,
  onSaved,
}: EditBookDialogProps) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(() => book?.title ?? '')
  const [author, setAuthor] = useState(() => book?.author ?? '')
  const [description, setDescription] = useState(
    () => book?.description ?? '',
  )
  const [tagNames, setTagNames] = useState<string[]>(
    () => book?.tags?.map((tag) => tag.name) ?? [],
  )
  const [tagInput, setTagInput] = useState('')
  const [coverBytes, setCoverBytes] = useState<Uint8Array | null>(null)
  const [previewUrl, setPreview] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  if (!book) return null

  const addTags = (raw: string) => {
    const incoming = raw
      .split(/[,\uFF0C]/)
      .map((name) => name.trim())
      .filter(Boolean)
    if (incoming.length === 0) return
    setTagNames((current) => {
      const seen = new Set(current.map((name) => name.toLocaleLowerCase()))
      const next = [...current]
      for (const name of incoming) {
        const key = name.toLocaleLowerCase()
        if (seen.has(key) || next.length >= 20) continue
        seen.add(key)
        next.push(name)
      }
      return next
    })
    setTagInput('')
  }

  const removeTag = (name: string) => {
    setTagNames((current) => current.filter((tag) => tag !== name))
  }

  const handleCover = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      const cover = await compressCover(file)
      setCoverBytes(cover.bytes)
      setPreview(cover.dataUrl)
    } catch {
      setError(t('library.saveFailed'))
    }
  }

  const handleSave = async () => {
    if (!title.trim()) {
      setError(t('library.invalidTitle'))
      return
    }
    setSaving(true)
    setError(null)
    try {
      const result = await window.electronAPI.updateBookMetadata(book.id, {
        title: title.trim(),
        author: author.trim() || null,
        description: description.trim() || null,
      })
      if (!result.ok) {
        setError(t('library.saveFailed'))
        return
      }
      const tagResult = await window.electronAPI.setBookTags(book.id, tagNames)
      if (!tagResult.ok) {
        setError(t('library.saveFailed'))
        return
      }
      if (coverBytes) {
        await window.electronAPI.saveCover(book.id, coverBytes)
      }
      await onSaved()
      onOpenChange(false)
    } catch {
      setError(t('library.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const suggestions = allTags.filter(
    (tag) =>
      !tagNames.some(
        (name) => name.toLocaleLowerCase() === tag.name.toLocaleLowerCase(),
      ),
  )

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onOpenChange(false)}>
      <DialogContent
        data-testid="edit-book-dialog"
        className="max-h-[90vh] max-w-[44rem] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{t('library.editBook')}</DialogTitle>
          <DialogDescription>{t('library.editBookSubtitle')}</DialogDescription>
        </DialogHeader>

        <div className="mt-5 flex flex-col gap-6 sm:flex-row">
          <div className="flex shrink-0 flex-col items-center gap-3">
            <div className="relative aspect-[2/3] w-[7.5rem] overflow-hidden rounded-xl border border-border/70 bg-muted shadow-sm">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={title || book.title}
                  className="size-full object-cover"
                />
              ) : (
                <BookCover book={book} />
              )}
            </div>
            <input
              ref={fileInputRef}
              data-testid="edit-cover-input"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => void handleCover(event.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlusIcon className="size-3.5" strokeWidth={1.8} />
              {t('library.coverChange')}
            </Button>
            <p className="text-center text-[10px] leading-relaxed text-muted-foreground">
              {t('library.coverHint')}
            </p>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="edit-title">{t('library.titleLabel')}</Label>
              <Input
                id="edit-title"
                data-testid="edit-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="edit-author">{t('library.authorLabel')}</Label>
              <Input
                id="edit-author"
                data-testid="edit-author"
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                maxLength={120}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="edit-description">
                {t('library.descriptionLabel')}
              </Label>
              <Textarea
                id="edit-description"
                data-testid="edit-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={t('library.descriptionPlaceholder')}
                maxLength={2000}
                rows={4}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="edit-tag-input">{t('library.tagsLabel')}</Label>
              <div
                className={cn(
                  'flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-border-strong/70 bg-card/70 px-2 py-1.5',
                  'focus-within:border-primary/50 focus-within:ring-[3px] focus-within:ring-ring/25',
                )}
              >
                <TagIcon
                  className="size-3.5 shrink-0 text-muted-foreground"
                  strokeWidth={1.8}
                />
                {tagNames.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary"
                  >
                    {name}
                    <button
                      type="button"
                      className="rounded-full p-0.5 transition-colors hover:bg-primary/15"
                      aria-label={t('library.removeTag', { name })}
                      onClick={() => removeTag(name)}
                    >
                      <XIcon className="size-2.5" strokeWidth={2.2} />
                    </button>
                  </span>
                ))}
                <input
                  id="edit-tag-input"
                  data-testid="edit-tag-input"
                  value={tagInput}
                  onChange={(event) => {
                    const value = event.target.value
                    if (/[,\uFF0C]$/.test(value)) {
                      addTags(value)
                    } else {
                      setTagInput(value)
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ',') {
                      event.preventDefault()
                      addTags(tagInput)
                    } else if (event.key === 'Backspace' && !tagInput) {
                      setTagNames((current) => current.slice(0, -1))
                    }
                  }}
                  placeholder={t('library.tagsPlaceholder')}
                  className="h-6 min-w-24 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground/70"
                />
              </div>
              <p className="text-[10px] text-muted-foreground">
                {t('library.tagsHint')}
              </p>
            </div>

            {suggestions.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                  {t('library.tagsSuggestions')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-surface px-2 py-1 text-[10.5px] text-muted-foreground transition-colors hover:border-primary/30 hover:text-primary"
                      onClick={() => addTags(tag.name)}
                    >
                      <PlusIcon className="size-2.5" strokeWidth={2.2} />
                      {tag.name}
                      <span className="text-[9px] opacity-60">{tag.count}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="mt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            data-testid="edit-save"
            onClick={() => void handleSave()}
            disabled={saving}
          >
            {saving ? t('library.saving') : t('library.saveChanges')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
