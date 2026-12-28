<script setup lang="ts">
import { computed, ref } from 'vue'
import { Crop } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { usePhoto } from '~/composables/use_photo'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import FramedPhoto from '~/components/vivariums/framed_photo.vue'
import FramingForm from '~/components/vivariums/framing_form.vue'

/**
 * The cover of a vivarium in its settings, as the tank shows it, and its
 * framing (docs/features/21-tank-shape-and-framing.md). One whose file
 * cannot be loaded is neither shown nor framed.
 */
const props = defineProps<{
  vivarium: Pick<
    Data.Vivarium,
    'id' | 'kind' | 'waterType' | 'coverId' | 'imageUrl' | 'tankShape' | 'framing'
  >
}>()

const { t } = useI18n()
const photo = usePhoto(() => props.vivarium.imageUrl)
const framed = computed(() => {
  const { coverId } = props.vivarium
  return coverId && photo.value ? { ...props.vivarium, coverId, imageUrl: photo.value } : null
})
const framing = ref(false)
</script>

<template>
  <div v-if="framed" class="flex flex-col items-start gap-3">
    <div
      class="relative aspect-(--tank-shape) w-[min(100%,15rem*var(--tank-shape))] overflow-hidden rounded-lg bg-muted"
      :style="{ '--tank-shape': framed.tankShape }"
      data-photo
    >
      <FramedPhoto :src="framed.imageUrl" :shape="framed.tankShape" :framing="framed.framing" />
    </div>
    <Button type="button" variant="secondary" @click="framing = true">
      <Crop />{{ t('vivariums.framing.action') }}
    </Button>
    <ResponsiveDialog v-model:open="framing" :title="t('vivariums.framing.title')">
      <FramingForm
        :vivarium="framed"
        :return-to="{ from: 'settings', tab: 'general' }"
        @close="framing = false"
      />
    </ResponsiveDialog>
  </div>
</template>
