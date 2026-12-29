<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from '@adonisjs/inertia/vue'
import { Crop, Eye, EyeOff, Image, Pencil, Trash2, Undo2 } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import MoreButton from '~/components/more_button.vue'
import { ACTION_PROPS } from '~/composables/use_photos_page'
import { useReturnFocus } from '~/composables/use_return_focus'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import type { OpenedPhoto } from '~/components/photos/photo_viewer.vue'
import EditPhotoDialog from '~/components/photos/edit_photo_dialog.vue'
import FramingForm from '~/components/vivariums/framing_form.vue'
import { returnQs, type WindowReturn } from '~/composables/use_window_return'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '~/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

/**
 * The "⋯" menu of the photo in full screen, with the actions the user may
 * do (docs/features/22-gallery.md): what concerns the cover is for the
 * owner. The page itself hides, puts back and deletes, as the photo may
 * then leave the full screen, with this menu. Opened from an entry of the
 * log, the cover is neither chosen nor framed
 * (docs/features/23-log-photos.md).
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  photo: OpenedPhoto
  /** Opened from an entry of the log: what goes back to it. */
  entryQs?: Record<string, string | number>
  /** Whether its file can be loaded: it is not framed otherwise. */
  readable: boolean
}>()
const emit = defineEmits<{
  gallery: [inGallery: boolean]
  delete: []
  edited: [photo: Data.Photo, change: { dateChanged: boolean }]
  coverChanged: []
}>()

const { t } = useI18n()
const router = useRouter()

const isCover = computed(() => props.vivarium.coverId === props.photo.id)
const mayLeave = computed(() => props.vivarium.isOwner || !isCover.value)
const returnTo = computed<WindowReturn>(() => ({
  from: 'photos',
  tab: props.photo.inGallery ? 'gallery' : 'hidden',
  photo: props.photo.id,
}))

const mayChooseCover = computed(() => props.vivarium.isOwner && !props.entryQs)

const editing = ref(false)
const framing = ref(false)
const confirming = ref<'hide' | 'delete' | null>(null)
const { remember, restore } = useReturnFocus()

const VISIT = { only: ACTION_PROPS, replace: true, preserveState: true, preserveScroll: true }

/**
 * The first time a photo is chosen, its framing follows.
 */
function useAsCover() {
  router.put(
    { route: 'vivarium_covers.update', routeParams: { id: props.vivarium.id } },
    { photoId: props.photo.id },
    {
      ...VISIT,
      onSuccess: (response) => {
        const { vivarium, photo } = response.props as unknown as Partial<typeof props>
        // Refused, the cover is another one
        if (!photo || vivarium?.coverId !== photo.id) return
        emit('coverChanged')
        framing.value = props.readable && !photo.framing
      },
    }
  )
}

function removeCover() {
  router.delete(
    {
      route: 'vivarium_covers.destroy',
      routeParams: { id: props.vivarium.id },
      qs: returnQs(returnTo.value),
    },
    { ...VISIT, onSuccess: () => emit('coverChanged') }
  )
}

function hide() {
  if (isCover.value) ask('hide')
  else emit('gallery', false)
}

function confirm() {
  if (confirming.value === 'hide') emit('gallery', false)
  else emit('delete')
  confirming.value = null
}

/**
 * Kept while the confirmation closes.
 */
const confirmation = ref({ title: '', description: '', submit: '' })
function ask(action: 'hide' | 'delete') {
  const texts = action === 'hide' ? 'photos.hide_cover' : 'photos.delete'
  confirmation.value = {
    title: t(`${texts}.title`),
    description: t(
      action === 'delete' && isCover.value
        ? 'photos.delete.cover_description'
        : `${texts}.description`
    ),
    submit: t(`${texts}.submit`),
  }
  remember()
  confirming.value = action
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <MoreButton :label="t('navigation.more_actions')" class="m-0" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="min-w-48">
      <DropdownMenuItem @select="editing = true">
        <Pencil />{{ t(props.entryQs ? 'photos.actions.edit_caption' : 'photos.actions.edit') }}
      </DropdownMenuItem>
      <DropdownMenuItem
        v-if="mayChooseCover && props.photo.inGallery && !isCover"
        @select="useAsCover"
      >
        <Image />{{ t('photos.actions.use_as_cover') }}
      </DropdownMenuItem>
      <template v-if="mayChooseCover && isCover">
        <DropdownMenuItem v-if="props.readable" @select="framing = true">
          <Crop />{{ t('vivariums.framing.action') }}
        </DropdownMenuItem>
        <DropdownMenuItem @select="removeCover">
          <Undo2 />{{ t('photos.actions.remove_cover') }}
        </DropdownMenuItem>
      </template>
      <DropdownMenuItem v-if="!props.photo.inGallery" @select="emit('gallery', true)">
        <Eye />{{
          t(
            props.entryQs || props.photo.logEntry
              ? 'photos.actions.add_to_gallery'
              : 'photos.actions.restore'
          )
        }}
      </DropdownMenuItem>
      <DropdownMenuItem v-else-if="mayLeave" @select="hide">
        <EyeOff />{{ t('photos.actions.hide') }}
      </DropdownMenuItem>
      <template v-if="mayLeave">
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" @select="ask('delete')">
          <Trash2 />{{ t('photos.actions.delete') }}
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>

  <EditPhotoDialog
    v-model:open="editing"
    :vivarium-id="props.vivarium.id"
    :photo="props.photo"
    :entry-qs="props.entryQs"
    @saved="(photo, change) => emit('edited', photo, change)"
  />

  <ResponsiveDialog v-model:open="framing" :title="t('vivariums.framing.title')">
    <FramingForm
      :vivarium="{
        ...props.vivarium,
        coverId: props.photo.id,
        imageUrl: props.photo.imageUrl,
        framing: props.photo.framing,
      }"
      :return-to="returnTo"
      :only="ACTION_PROPS"
      @close="framing = false"
    />
  </ResponsiveDialog>

  <AlertDialog
    :open="confirming !== null"
    @update:open="(isOpen: boolean) => !isOpen && (confirming = null)"
  >
    <AlertDialogContent @close-auto-focus="restore">
      <AlertDialogHeader>
        <AlertDialogTitle>{{ confirmation.title }}</AlertDialogTitle>
        <AlertDialogDescription>{{ confirmation.description }}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel type="button">{{ t('photos.form.cancel') }}</AlertDialogCancel>
        <Button type="button" variant="destructive" @click="confirm">
          {{ confirmation.submit }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
