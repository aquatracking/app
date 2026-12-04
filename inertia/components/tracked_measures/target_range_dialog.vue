<script setup lang="ts">
import { ref, watch } from 'vue'
import { SlidersHorizontal } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import { useTargetRanges, type TargetRange } from '~/composables/use_target_ranges'
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from '~/components/ui/field'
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
 * Target range and alert limits of a tracked measure
 * (docs/features/10-target-ranges.md): four optional bounds, filled with
 * the values the catalog recommends on demand, saved together.
 */
const props = defineProps<{ vivariumId: string; trackedMeasure: Data.TrackedMeasure }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { typeLabel, inputValue } = useMeasures()
const { hasBounds } = useTargetRanges()

type Bound = keyof TargetRange
const BOUNDS: Bound[] = ['alertMin', 'targetMin', 'targetMax', 'alertMax']

function fieldsOf(range: TargetRange) {
  const { decimals } = props.trackedMeasure.measureType
  return Object.fromEntries(
    BOUNDS.map((bound) => [bound, range[bound] === null ? '' : inputValue(range[bound], decimals)])
  ) as Record<Bound, string>
}

/**
 * The fields start from the saved bounds each time the dialog opens.
 */
const fields = ref(fieldsOf(props.trackedMeasure.targetRange))
watch(open, (isOpen) => {
  if (isOpen) {
    fields.value = fieldsOf(props.trackedMeasure.targetRange)
  }
})

function useRecommended() {
  fields.value = fieldsOf(props.trackedMeasure.recommendedTargetRange)
}

const groups: { legend: string; bounds: [Bound, Bound] }[] = [
  { legend: 'target_ranges.dialog.target', bounds: ['targetMin', 'targetMax'] },
  { legend: 'target_ranges.dialog.alert', bounds: ['alertMin', 'alertMax'] },
]
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <Button
        variant="ghost"
        size="sm"
        :aria-label="
          t('target_ranges.edit_label', { name: typeLabel(props.trackedMeasure.measureType) })
        "
      >
        <SlidersHorizontal />
        <span class="hidden sm:inline">{{ t('target_ranges.edit') }}</span>
      </Button>
    </DialogTrigger>
    <DialogContent class="sm:max-w-lg">
      <Form
        v-slot="{ errors, processing }"
        route="tracked_measures.update"
        :params="{ id: props.vivariumId, trackedMeasureId: props.trackedMeasure.id }"
        :options="{ preserveScroll: true }"
        class="flex flex-col gap-4"
        @success="open = false"
      >
        <DialogHeader>
          <DialogTitle>{{
            t('target_ranges.dialog.title', {
              name: typeLabel(props.trackedMeasure.measureType),
            })
          }}</DialogTitle>
          <DialogDescription>{{ t('target_ranges.dialog.description') }}</DialogDescription>
        </DialogHeader>

        <FieldSet v-for="group in groups" :key="group.legend">
          <FieldLegend variant="label">
            {{ t(group.legend) }}
            <span v-if="props.trackedMeasure.measureType.unit" class="text-muted-foreground">
              ({{ props.trackedMeasure.measureType.unit }})</span
            >
          </FieldLegend>
          <div class="grid grid-cols-2 gap-4">
            <Field
              v-for="(bound, index) in group.bounds"
              :key="bound"
              :data-invalid="!!errors[bound]"
            >
              <FieldLabel :for="`range-${bound}`">{{
                t(index === 0 ? 'target_ranges.dialog.min' : 'target_ranges.dialog.max')
              }}</FieldLabel>
              <Input
                :id="`range-${bound}`"
                v-model="fields[bound]"
                :name="bound"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                :aria-invalid="!!errors[bound]"
              />
              <FieldError :errors="[errors[bound]]" />
            </Field>
          </div>
        </FieldSet>

        <DialogFooter class="sm:justify-between">
          <Button
            v-if="hasBounds(props.trackedMeasure.recommendedTargetRange)"
            type="button"
            variant="outline"
            @click="useRecommended"
          >
            {{ t('target_ranges.dialog.recommended') }}
          </Button>
          <div class="flex flex-col-reverse gap-2 sm:ml-auto sm:flex-row">
            <Button type="button" variant="outline" @click="open = false">
              {{ t('target_ranges.dialog.cancel') }}
            </Button>
            <Button type="submit" :disabled="processing">
              {{ t('target_ranges.dialog.submit') }}
            </Button>
          </div>
        </DialogFooter>
      </Form>
    </DialogContent>
  </Dialog>
</template>
