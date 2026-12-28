import type { Crop } from '~/photos/crop'

/** Side of a preview, in pixels: enough for a line of the window. */
const PREVIEW_SIDE = 240

/**
 * A small square image of the center of a photo, or of the part of it that
 * is kept, as a data URL: nothing has to be released.
 */
export function squarePreview(
  source: CanvasImageSource,
  { width, height }: { width: number; height: number },
  crop: Crop | null = null
) {
  const kept = crop ?? { x: 0, y: 0, width: 1, height: 1 }
  const side = Math.min(kept.width * width, kept.height * height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PREVIEW_SIDE
  canvas
    .getContext('2d')!
    .drawImage(
      source,
      (kept.x + kept.width / 2) * width - side / 2,
      (kept.y + kept.height / 2) * height - side / 2,
      side,
      side,
      0,
      0,
      PREVIEW_SIDE,
      PREVIEW_SIDE
    )
  return canvas.toDataURL('image/webp', 0.8)
}

/**
 * The preview of a file, decoded in a reduced size and released at once: a
 * phone does not have the memory for a batch in full size. Null when the
 * browser cannot read it, which the server decides for good.
 */
export async function filePreview(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: 'from-image',
      resizeWidth: 2 * PREVIEW_SIDE,
    })
    try {
      return squarePreview(bitmap, bitmap)
    } finally {
      bitmap.close()
    }
  } catch {
    return null
  }
}
