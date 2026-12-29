<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Page } from '@inertiajs/core'
import { usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { Textarea } from '~/components/ui/textarea'
import { DialogFooter } from '~/components/ui/dialog'
import { useNow } from '~/composables/use_now'
import { useI18n } from '~/composables/use_i18n'
import { dateIn } from '~/composables/use_vivarium'
import { PHOTO_PROPS } from '~/composables/use_photos_page'
import type { OpenedPhoto } from '~/components/photos/photo_viewer.vue'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import { Field, FieldError, FieldGroup, FieldLabel } from '~/components/ui/field'

/**
 * The date and the caption of a photo, which stays open in full screen
 * (docs/features/22-gallery.md). With another date, the photo changes
 * place: the grid is loaded again from its start with it. A photo of an
 * entry of the log has the date of the entry: only its caption is changed
 * (docs/features/23-log-photos.md).
 */
const props = defineProps<{
  vivariumId: string
  photo: OpenedPhoto
  /** Opened from an entry of the log: what goes back to it. */
  entryQs?: Record<string, string | number>
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [photo: Data.Photo, change: { dateChanged: boolean }] }>()

const { t } = useI18n()
const now = useNow()
const page = usePage()
const today = computed(() => dateIn(now.value, page.props.timezone))

const attached = computed(() => !!props.entryQs || !!props.photo.logEntry)

const takenOn = ref(props.photo.takenOn)
watch(open, () => (takenOn.value = props.photo.takenOn))
const dateChanged = computed(() => takenOn.value !== props.photo.takenOn)

/**
 * Read before the visit replaces the photo.
 */
const sentWithDate = ref(false)

const options = computed(() => ({
  preserveScroll: true,
  preserveState: true,
  replace: true,
  // The page of an entry has the photo in its entries
  only: dateChanged.value || props.entryQs ? [] : PHOTO_PROPS,
}))

function onSuccess(response: Page) {
  open.value = false
  const { photo } = props.entryQs
    ? props
    : (response.props as unknown as { photo: Data.Photo | null })
  if (photo) emit('saved', photo, { dateChanged: sentWithDate.value })
}
</script>

<template>
  <ResponsiveDialog
    v-model:open="open"
    :title="t(props.entryQs ? 'photos.edit.caption_title' : 'photos.edit.title')"
  >
    <Form
      v-slot="{ errors, processing }"
      route="photos.update"
      :params="{ id: props.vivariumId, photoId: props.photo.id }"
      :qs="props.entryQs"
      :options="options"
      class="flex flex-col gap-4"
      @start="sentWithDate = dateChanged"
      @success="onSuccess"
    >
      <FieldGroup>
        <p v-if="props.photo.logEntry" class="text-sm text-muted-foreground">
          {{ t('photos.edit.attached_date') }}
        </p>
        <Field v-if="!attached" :data-invalid="!!errors.takenOn">
          <FieldLabel for="photo-taken-on">{{ t('photos.form.taken_on') }}</FieldLabel>
          <Input
            id="photo-taken-on"
            v-model="takenOn"
            name="takenOn"
            type="date"
            :max="today > props.photo.takenOn ? today : props.photo.takenOn"
            :aria-invalid="!!errors.takenOn"
          />
          <FieldError :errors="[errors.takenOn]" />
        </Field>
        <Field :data-invalid="!!errors.caption">
          <FieldLabel for="photo-caption">{{ t('photos.form.caption') }}</FieldLabel>
          <Textarea
            id="photo-caption"
            name="caption"
            maxlength="500"
            :default-value="props.photo.caption ?? ''"
            :aria-invalid="!!errors.caption"
          />
          <FieldError :errors="[errors.caption]" />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="secondary" @click="open = false">
          {{ t('photos.form.cancel') }}
        </Button>
        <Button type="submit" :disabled="processing">{{ t('photos.edit.submit') }}</Button>
      </DialogFooter>
    </Form>
  </ResponsiveDialog>
</template>
