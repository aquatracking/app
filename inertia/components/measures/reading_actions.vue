<script setup lang="ts">
import { ref } from 'vue'
import { Ellipsis, Pencil, Trash2 } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import DeleteReadingDialog from '~/components/measures/delete_reading_dialog.vue'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

/**
 * Actions of a reading of the activity: edit it and, unless the activity
 * is filtered by type, delete it. A menu with both, a button with "Edit"
 * alone (docs/ui.md).
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id'>
  reading: Pick<Data.Reading, 'measuredAt' | 'measures'>
  qs: Record<string, string | number>
  deletable: boolean
}>()

const { t } = useI18n()
const { formatDateTime } = useDates()
const deleting = ref(false)
</script>

<template>
  <Button v-if="!props.deletable" variant="ghost" size="sm" as-child>
    <Link
      route="measures.edit_reading"
      :params="{ id: props.vivarium.id, measuredAt: props.reading.measuredAt }"
      :qs="props.qs"
      preserve-scroll
      ><Pencil />{{ t('measures.reading.edit') }}</Link
    >
  </Button>
  <DropdownMenu v-else>
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="
          t('measures.reading.actions', { date: formatDateTime(props.reading.measuredAt) })
        "
      >
        <Ellipsis />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem as-child>
        <Link
          route="measures.edit_reading"
          :params="{ id: props.vivarium.id, measuredAt: props.reading.measuredAt }"
          :qs="props.qs"
          preserve-scroll
          ><Pencil />{{ t('measures.reading.edit') }}</Link
        >
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" @select="deleting = true">
        <Trash2 />{{ t('measures.reading.delete') }}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
  <DeleteReadingDialog
    v-if="props.deletable"
    v-model:open="deleting"
    :vivarium="props.vivarium"
    :reading="props.reading"
    :qs="props.qs"
  />
</template>
