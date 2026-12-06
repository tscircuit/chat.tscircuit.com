export interface ClipboardItemLike {
  kind: string
  type: string
  getAsFile: () => File | null
}

export interface ClipboardDataLike {
  items?: ArrayLike<ClipboardItemLike> | null
  files?: ArrayLike<File> | null
  getData?: (format: string) => string
}

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
}

function normalizePastedImageFile(
  file: File,
  timestamp: number,
  index: number,
): File {
  if (file.name.trim().length > 0) {
    return file
  }
  const ext = MIME_EXTENSIONS[file.type] || file.type.split("/")[1] || "png"
  return new File([file], `pasted-image-${timestamp}-${index}.${ext}`, {
    type: file.type,
    lastModified: file.lastModified || timestamp,
  })
}

export function extractPastedImageFiles(
  clipboardData: ClipboardDataLike | null | undefined,
  now: () => number = Date.now,
): File[] {
  if (!clipboardData) return []

  const rawFiles: File[] = []
  if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i]
      if (item && item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile()
        if (file) rawFiles.push(file)
      }
    }
  }

  if (rawFiles.length === 0 && clipboardData.files) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const file = clipboardData.files[i]
      if (file?.type.startsWith("image/")) {
        rawFiles.push(file)
      }
    }
  }

  if (rawFiles.length === 0) return []
  const timestamp = now()
  return rawFiles.map((file, idx) =>
    normalizePastedImageFile(file, timestamp, idx + 1),
  )
}

export function handleClipboardImagePaste({
  clipboardData,
  preventDefault,
  isLoading,
  onImageFiles,
}: {
  clipboardData: ClipboardDataLike | null | undefined
  preventDefault: () => void
  isLoading: boolean
  onImageFiles: (files: File[]) => void
}): boolean {
  if (isLoading) return false

  const imageFiles = extractPastedImageFiles(clipboardData)
  if (imageFiles.length === 0) return false

  const plainText = clipboardData?.getData?.("text/plain") ?? ""
  if (plainText.length === 0) {
    preventDefault()
  }

  onImageFiles(imageFiles)
  return true
}
