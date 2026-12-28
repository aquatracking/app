import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { PhotoService } from '#services/photo_service'
import { ResultWithImage, ToolRefusal, UUID, findVivarium, runTool } from '#mcp/tool'
import AssistantPhotoTransformer from '#transformers/assistant_photo_transformer'

/**
 * One photo of a vivarium, with its image
 * (docs/features/23-log-photos.md).
 */
export function registerGetPhoto(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'get_photo',
    {
      title: 'Get a photo',
      description:
        'Returns one photo of a tank, hidden or not: its image, 1024 px at most on its longest side, with its date, caption, author and the log entry it is attached to, if any. One photo per call.',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        photoId: z.string().describe('Id of the photo, from list_photos or a log entry'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId, photoId }) =>
      runTool(context, 'get_photo', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const photo = UUID.test(photoId)
          ? await vivarium
              .related('photos')
              .query()
              .where('id', photoId)
              .preload('author')
              .preload('logEntry')
              .first()
          : null
        if (!photo) {
          throw new ToolRefusal(
            'E_PHOTO_NOT_FOUND',
            context.i18n.t('assistant.errors.photo_not_found')
          )
        }
        const service = await app.container.make(PhotoService)
        return new ResultWithImage(
          AssistantPhotoTransformer.transform(photo, context.i18n),
          await service.jpeg(photo)
        )
      })
  )
}
