export const ALLOWED_IMAGE_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const

export type AllowedImageContentType =
  (typeof ALLOWED_IMAGE_CONTENT_TYPES)[number]

export const IMAGE_FILE_ACCEPT = ALLOWED_IMAGE_CONTENT_TYPES.join(",")

export const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024

export function isAllowedImageContentType(
  contentType: string,
): contentType is AllowedImageContentType {
  return (ALLOWED_IMAGE_CONTENT_TYPES as readonly string[]).includes(
    contentType,
  )
}

export function validateImageFile(
  file: Blob,
): { ok: true } | { ok: false; error: string } {
  if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
    return {
      ok: false,
      error: "File size should be less than 5MB",
    }
  }

  if (!isAllowedImageContentType(file.type)) {
    return {
      ok: false,
      error: "File type should be JPEG, PNG, WEBP, or GIF",
    }
  }

  return { ok: true }
}
