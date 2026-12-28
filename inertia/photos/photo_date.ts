import { createReader } from 'exifreader/core'
import { jpeg, png, webp } from 'exifreader/formats'
import { DateTimeOriginal } from 'exifreader/tags/exif'

/**
 * Reads the date a photo was taken on, and nothing else of its EXIF data:
 * never its position. This module, with the library, is only loaded by
 * import() when the "Add photos" window opens.
 */
const reader = createReader({ formats: [jpeg, png, webp], tags: [DateTimeOriginal] })

/**
 * The EXIF data are at the start of a JPEG file, in a segment of 64 KB at
 * most. In the two other formats, they may be at the end.
 */
const JPEG_START = 128 * 1024

/**
 * The day written by the camera ("YYYY-MM-DD"), without any conversion of
 * time zone. Null when the file has none, or an impossible one.
 */
export async function dayTaken(file: File): Promise<string | null> {
  try {
    const tags = await reader.load(file.type === 'image/jpeg' ? file.slice(0, JPEG_START) : file)
    const [, year, month, day] =
      /^(\d{4}):(\d{2}):(\d{2})/.exec(tags.exif?.DateTimeOriginal?.description ?? '') ?? []
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
    const written = `${year}-${month}-${day}`
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(written) ? written : null
  } catch {
    return null
  }
}
