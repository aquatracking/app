import Photo from '#models/photo'
import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'

/**
 * Photos of the gallery, taken yesterday, by default. The vivarium comes
 * from "merge({ vivariumId })". Their files are not written.
 */
export const PhotoFactory = factory
  .define(Photo, () => {
    return {
      authorId: null,
      takenOn: DateTime.utc().minus({ days: 1 }).startOf('day'),
      caption: null,
      inGallery: true,
      isCover: false,
    }
  })
  .build()
