<script setup lang="ts">
import { ref } from 'vue'
import { Plus } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import ReadingForm from '~/components/measures/reading_form.vue'
import ResponsiveDialog from '~/components/responsive_dialog.vue'

/**
 * "New reading" of the dashboard and the charts (docs/ui.md): the primary
 * action of the header, floating at the bottom of the screen on mobile,
 * that opens the reading form in a window, or a panel from the bottom on
 * mobile. Without tracked measures, it invites to add some instead
 * (docs/features/06-measures.md), or to ask the owner, who alone changes
 * them (docs/features/11-sharing.md).
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium.Variants['forViewer'], 'id' | 'isOwner'>
  fields: Data.MeasureTypeDefinition[]
}>()

const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <ResponsiveDialog
    v-model:open="open"
    :title="t('measures.reading.new')"
    :description="
      props.fields.length > 0
        ? undefined
        : props.vivarium.isOwner
          ? t('measures.reading.no_tracked_measures')
          : t('measures.reading.no_tracked_measures_member')
    "
  >
    <template #trigger>
      <Button
        class="fixed right-4 bottom-4 z-40 h-12 rounded-full px-5 shadow-lg md:static md:h-8 md:rounded-lg md:px-2.5 md:shadow-none"
      >
        <Plus />{{ t('measures.reading.new') }}
      </Button>
    </template>
    <ReadingForm
      v-if="props.fields.length > 0 && open"
      :vivarium="props.vivarium"
      :fields="props.fields"
      @success="open = false"
      @cancel="open = false"
    />
    <Button v-else-if="props.vivarium.isOwner" as-child>
      <Link route="tracked_measures.index" :params="{ id: props.vivarium.id }">{{
        t('measures.reading.add_tracked_measures')
      }}</Link>
    </Button>
  </ResponsiveDialog>
</template>
