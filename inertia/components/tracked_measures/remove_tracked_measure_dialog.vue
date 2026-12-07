<script setup lang="ts">
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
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
 * Confirmation to stop tracking a type that has a target range or a
 * schedule of its own, which will be lost
 * (docs/features/10-target-ranges.md, docs/features/14-measure-schedule.md).
 * Opened from the menu of the tracked measure.
 */
const props = defineProps<{ vivariumId: string; trackedMeasure: Data.TrackedMeasure }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { typeLabel } = useMeasures()
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        route="tracked_measures.destroy"
        :params="{ id: props.vivariumId, trackedMeasureId: props.trackedMeasure.id }"
        :options="{ preserveScroll: true }"
        class="contents"
        @success="open = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            t('target_ranges.remove_confirm.title', {
              name: typeLabel(props.trackedMeasure.measureType),
            })
          }}</AlertDialogTitle>
          <AlertDialogDescription>{{
            t('target_ranges.remove_confirm.description')
          }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{
            t('target_ranges.remove_confirm.cancel')
          }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('target_ranges.remove_confirm.submit') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
