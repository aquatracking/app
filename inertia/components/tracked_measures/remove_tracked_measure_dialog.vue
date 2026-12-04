<script setup lang="ts">
import { ref } from 'vue'
import { X } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import { useTargetRanges } from '~/composables/use_target_ranges'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog'

/**
 * Stops tracking a type (docs/features/05-tracked-measures.md). At once
 * without a target range; with one, after a confirmation that says it
 * will be lost (docs/features/10-target-ranges.md).
 */
const props = defineProps<{ vivariumId: string; trackedMeasure: Data.TrackedMeasure }>()

const { t } = useI18n()
const { typeLabel } = useMeasures()
const { hasBounds } = useTargetRanges()
const open = ref(false)
</script>

<template>
  <Dialog v-if="hasBounds(props.trackedMeasure.targetRange)" v-model:open="open">
    <DialogTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        :aria-label="
          t('tracked_measures.remove', { name: typeLabel(props.trackedMeasure.measureType) })
        "
      >
        <X />
      </Button>
    </DialogTrigger>
    <DialogContent class="sm:max-w-lg">
      <Form
        v-slot="{ processing }"
        route="tracked_measures.destroy"
        :params="{ id: props.vivariumId, trackedMeasureId: props.trackedMeasure.id }"
        :options="{ preserveScroll: true }"
        @success="open = false"
      >
        <DialogHeader>
          <DialogTitle>{{
            t('target_ranges.remove_confirm.title', {
              name: typeLabel(props.trackedMeasure.measureType),
            })
          }}</DialogTitle>
          <DialogDescription>{{ t('target_ranges.remove_confirm.description') }}</DialogDescription>
        </DialogHeader>
        <DialogFooter class="mt-4">
          <Button type="button" variant="outline" @click="open = false">
            {{ t('target_ranges.remove_confirm.cancel') }}
          </Button>
          <Button type="submit" :disabled="processing">
            {{ t('target_ranges.remove_confirm.submit') }}
          </Button>
        </DialogFooter>
      </Form>
    </DialogContent>
  </Dialog>
  <Form
    v-else
    route="tracked_measures.destroy"
    :params="{ id: props.vivariumId, trackedMeasureId: props.trackedMeasure.id }"
    :options="{ preserveScroll: true }"
  >
    <Button
      type="submit"
      variant="ghost"
      size="icon"
      :aria-label="
        t('tracked_measures.remove', { name: typeLabel(props.trackedMeasure.measureType) })
      "
    >
      <X />
    </Button>
  </Form>
</template>
