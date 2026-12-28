<script setup lang="ts">
import { computed, ref } from 'vue'
import { Crop, Images, Undo2 } from '@lucide/vue'
import { Form, Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { usePhoto } from '~/composables/use_photo'
import { useScene } from '~/composables/use_scene'
import { returnQs, type WindowReturn } from '~/composables/use_window_return'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import FramedPhoto from '~/components/vivariums/framed_photo.vue'
import FramingForm from '~/components/vivariums/framing_form.vue'

/**
 * The cover of a vivarium in its settings, as the tank shows it, with its
 * framing and the way back to the drawing, or the drawing of its kind. A
 * photo is chosen, and added, on the page of the photos
 * (docs/features/22-gallery.md, "Photo de couverture"). A cover whose file
 * cannot be loaded is not framed: the drawing is shown, as on the tank.
 */
const props = defineProps<{
  vivarium: Pick<
    Data.Vivarium,
    'id' | 'kind' | 'waterType' | 'coverId' | 'imageUrl' | 'tankShape' | 'framing'
  >
}>()

const RETURN_TO: WindowReturn = { from: 'settings', tab: 'general' }

const { t } = useI18n()
const photo = usePhoto(() => props.vivarium.imageUrl)
const scene = useScene(() => props.vivarium)
const framed = computed(() => {
  const { coverId } = props.vivarium
  return coverId && photo.value ? { ...props.vivarium, coverId, imageUrl: photo.value } : null
})
const framing = ref(false)
</script>

<template>
  <div class="flex flex-col items-start gap-3" data-cover>
    <div
      class="relative aspect-(--tank-shape) w-[min(100%,15rem*var(--tank-shape))] overflow-hidden rounded-lg bg-muted"
      :style="{ '--tank-shape': props.vivarium.tankShape }"
    >
      <FramedPhoto
        :src="photo ?? scene"
        :shape="props.vivarium.tankShape"
        :framing="photo ? props.vivarium.framing : null"
      />
    </div>
    <div class="flex flex-wrap gap-2">
      <Button v-if="framed" type="button" variant="secondary" @click="framing = true">
        <Crop />{{ t('vivariums.framing.action') }}
      </Button>
      <Form
        v-if="props.vivarium.coverId"
        v-slot="{ processing }"
        route="vivarium_covers.destroy"
        :params="{ id: props.vivarium.id }"
        :qs="returnQs(RETURN_TO)"
        :options="{ preserveScroll: true }"
      >
        <Button type="submit" variant="secondary" :disabled="processing">
          <Undo2 />{{ t('photos.actions.remove_cover') }}
        </Button>
      </Form>
      <Button as-child variant="secondary">
        <Link route="photos.index" :params="{ id: props.vivarium.id }">
          <Images />{{ t('photos.choose') }}
        </Link>
      </Button>
    </div>
    <ResponsiveDialog v-if="framed" v-model:open="framing" :title="t('vivariums.framing.title')">
      <FramingForm :vivarium="framed" :return-to="RETURN_TO" @close="framing = false" />
    </ResponsiveDialog>
  </div>
</template>
