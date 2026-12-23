<script setup lang="ts">
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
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

/**
 * Deletion of a whole reading, confirmed with its number of measures
 * and its note. Opened from the menu of the reading.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id'>
  reading: Pick<Data.Reading, 'measuredAt' | 'measures' | 'note'>
  qs?: Record<string, string | number>
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { formatDateTime } = useDates()
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        route="measures.destroy_reading"
        :params="{ id: props.vivarium.id, measuredAt: props.reading.measuredAt }"
        :qs="props.qs"
        :options="{ preserveScroll: true }"
        class="contents"
        @success="open = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            t('measures.reading.delete_title', { date: formatDateTime(props.reading.measuredAt) })
          }}</AlertDialogTitle>
          <AlertDialogDescription>{{
            t('measures.reading.delete_description', {
              count: props.reading.measures.length,
              note: props.reading.note ? 'yes' : 'no',
            })
          }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('measures.reading.cancel') }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('measures.reading.delete_submit') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
