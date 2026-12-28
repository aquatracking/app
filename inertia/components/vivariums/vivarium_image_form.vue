<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Crop, ImagePlus } from '@lucide/vue'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { usePhoto } from '~/composables/use_photo'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import FramedPhoto from '~/components/vivariums/framed_photo.vue'
import FramingForm from '~/components/vivariums/framing_form.vue'
import { Field, FieldDescription, FieldError, FieldLabel } from '~/components/ui/field'

/**
 * Upload, replacement, framing and removal of the photo of a vivarium,
 * shown beside the field when the drawer, not the window, is wide enough,
 * as the tank shows it. A new photo is framed at once
 * (docs/features/21-tank-shape-and-framing.md); one whose file cannot be
 * loaded is neither shown nor framed.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'kind' | 'waterType' | 'imageUrl' | 'tankShape' | 'framing'>
}>()

const { t } = useI18n()
const chosen = ref(false)
const photo = usePhoto(() => props.vivarium.imageUrl)

const framing = ref(false)
const frameButton = useTemplateRef('frameButton')

/**
 * The window gives focus back to the button, even when it opens after an
 * upload.
 */
function openFraming() {
  frameButton.value?.$el.focus()
  framing.value = true
}

const previousUrl = ref(props.vivarium.imageUrl)

/**
 * A refused photo is a success too for the form, redirected with a
 * notification: only an accepted one has a new URL.
 */
async function onUploaded() {
  chosen.value = false
  await nextTick()
  if (photo.value && photo.value !== previousUrl.value) openFraming()
}
</script>

<template>
  <div class="@container">
    <div class="flex flex-col gap-4 @lg:flex-row @lg:items-start">
      <div v-if="photo" class="flex shrink-0 flex-col items-start gap-3 @lg:w-65">
        <div
          class="relative aspect-(--tank-shape) w-[min(100%,15rem*var(--tank-shape))] overflow-hidden rounded-lg bg-muted"
          :style="{ '--tank-shape': props.vivarium.tankShape }"
          data-photo
        >
          <FramedPhoto
            :src="photo"
            :shape="props.vivarium.tankShape"
            :framing="props.vivarium.framing"
          />
        </div>
        <Button ref="frameButton" type="button" variant="secondary" @click="openFraming">
          <Crop />{{ t('vivariums.framing.action') }}
        </Button>
        <ResponsiveDialog v-model:open="framing" :title="t('vivariums.framing.title')">
          <FramingForm
            :vivarium="{ ...props.vivarium, imageUrl: photo }"
            @close="framing = false"
          />
        </ResponsiveDialog>
      </div>
      <div class="flex min-w-0 flex-1 flex-col gap-3">
        <Form
          v-slot="{ errors, processing }"
          route="vivarium_images.update"
          :params="{ id: props.vivarium.id }"
          :options="{ preserveScroll: true }"
          reset-on-success
          @start="previousUrl = props.vivarium.imageUrl"
          @success="onUploaded"
        >
          <Field :data-invalid="!!errors.image">
            <FieldLabel for="image">
              {{ props.vivarium.imageUrl ? t('vivariums.image.change') : t('vivariums.image.add') }}
            </FieldLabel>
            <div class="flex flex-wrap gap-2">
              <Input
                id="image"
                name="image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="flex-1 py-2"
                :aria-invalid="!!errors.image"
                @change="chosen = true"
              />
              <Button type="submit" variant="secondary" :disabled="processing || !chosen">
                <ImagePlus />
                {{ t('vivariums.image.submit') }}
              </Button>
            </div>
            <FieldDescription>{{ t('vivariums.image.hint') }}</FieldDescription>
            <FieldError :errors="[errors.image]" />
          </Field>
        </Form>
        <Form
          v-if="props.vivarium.imageUrl"
          v-slot="{ processing }"
          route="vivarium_images.destroy"
          :params="{ id: props.vivarium.id }"
        >
          <Button type="submit" variant="ghost" class="-ml-4" :disabled="processing">
            {{ t('vivariums.image.remove') }}
          </Button>
        </Form>
      </div>
    </div>
  </div>
</template>
