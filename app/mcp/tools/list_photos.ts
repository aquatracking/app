import { z } from 'zod'
import app from '@adonisjs/core/services/app'
import type { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { findVivarium, runTool } from '#mcp/tool'
import { localDates } from '#mcp/tools/local_days'
import { PhotoService } from '#services/photo_service'
import AssistantPhotoTransformer from '#transformers/assistant_photo_transformer'

/**
 * The photos of a vivarium, in its gallery and hidden, without their
 * images (docs/features/23-log-photos.md).
 */
export function registerListPhotos(server: McpServer, context: AssistantContext) {
  server.registerTool(
    'list_photos',
    {
      title: 'List photos',
      description:
        'Returns the photos of a tank, without their images, from the most recent, 50 per page: date, caption, author, whether each is in the gallery or hidden, whether it is the cover of the tank, and the log entry it is attached to, if any. Get the image of one with get_photo and its "id". Filter by gallery, and by dates ("from" and "to" included, "YYYY-MM-DD").',
      inputSchema: z.object({
        vivariumId: z.string().describe('Id from list_vivariums'),
        inGallery: z
          .boolean()
          .optional()
          .describe('true for the gallery only, false for the hidden photos only; all without it'),
        from: z.string().optional().describe('First day included, "YYYY-MM-DD"'),
        to: z.string().optional().describe('Last day included, "YYYY-MM-DD"'),
        page: z.number().int().min(1).optional().describe('Page number, from 1'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ vivariumId, inGallery, from, to, page }) =>
      runTool(context, 'list_photos', async () => {
        const vivarium = await findVivarium(context, vivariumId, 'view')
        const service = await app.container.make(PhotoService)
        const photos = await service.page(vivarium, {
          ...localDates(context, from, to),
          inGallery,
          page: page ?? 1,
        })
        return {
          page: photos.currentPage,
          lastPage: photos.lastPage,
          photos: AssistantPhotoTransformer.transform(photos.all(), context.i18n),
        }
      })
  )
}
