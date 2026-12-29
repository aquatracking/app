<script setup lang="ts">
import { computed, ref } from 'vue'
import { Pencil, Trash2 } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import MoreButton from '~/components/more_button.vue'
import { useI18n } from '~/composables/use_i18n'
import { photosOfDeletion } from '#helpers/entry_photos'
import { useLog } from '~/composables/use_log'
import { useDates } from '~/composables/use_dates'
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
 * Actions of an entry of the log (docs/features/13-log.md): a "⋯" menu
 * with "Edit", which the log page opens, and "Delete", confirmed with the
 * category and the date of the entry, and what becomes of its photos
 * (docs/features/23-log-photos.md).
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id'>
  entry: Data.LogEntry
  /**
   * Filter and page of the log to go back to.
   */
  qs: Record<string, string | number>
}>()
const emit = defineEmits<{ edit: [] }>()

const { t } = useI18n()
const { categoryLabel } = useLog()
const { formatDateTime } = useDates()
const deleting = ref(false)
const photos = computed(() => photosOfDeletion(props.entry.photos))
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <MoreButton
        :label="
          t('log.entry.actions', {
            category: categoryLabel(props.entry.category),
            date: formatDateTime(props.entry.occurredAt),
          })
        "
      />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem @select="emit('edit')"
        ><Pencil />{{ t('log.entry.edit') }}</DropdownMenuItem
      >
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" @select="deleting = true">
        <Trash2 />{{ t('log.entry.delete') }}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
  <AlertDialog v-model:open="deleting">
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        route="log_entries.destroy"
        :params="{ id: props.vivarium.id, entryId: props.entry.id }"
        :qs="props.qs"
        :options="{ preserveScroll: true }"
        class="contents"
        @success="deleting = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('log.entry.delete_title') }}</AlertDialogTitle>
          <AlertDialogDescription>
            {{
              t('log.entry.delete_description', {
                category: categoryLabel(props.entry.category),
                date: formatDateTime(props.entry.occurredAt),
              })
            }}
            <template v-if="photos">{{ t(photos.key, photos.data) }}</template>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('log.form.cancel') }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('log.entry.delete_submit') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
