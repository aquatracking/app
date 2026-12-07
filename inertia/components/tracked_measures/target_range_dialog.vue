<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Data } from '@generated/data'
import { Form } from '@adonisjs/inertia/vue'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { Separator } from '~/components/ui/separator'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import { useSchedule, type Schedule } from '~/composables/use_schedule'
import { useTargetRanges, type TargetRange } from '~/composables/use_target_ranges'
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from '~/components/ui/field'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'

/**
 * Ranges and schedule of a tracked measure, saved together: its target
 * range and alert limits, four optional bounds
 * (docs/features/10-target-ranges.md), then how often it is to be
 * measured and after how long its last value is stale, two optional
 * durations in days (docs/features/14-measure-schedule.md). Each group
 * has, beside its title, the button that fills its fields with the
 * values of the catalog, sent by the server. Opened from the menu of the
 * tracked measure, or from its chart ("?edit=").
 */
const props = defineProps<{ vivariumId: string; trackedMeasure: Data.TrackedMeasure }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { typeLabel, inputValue } = useMeasures()
const { hasBounds } = useTargetRanges()
const { hasDurations } = useSchedule()

type Bound = keyof TargetRange
const BOUNDS: Bound[] = ['alertMin', 'targetMin', 'targetMax', 'alertMax']

function boundFields(range: TargetRange) {
  const { decimals } = props.trackedMeasure.measureType
  return Object.fromEntries(
    BOUNDS.map((bound) => [bound, range[bound] === null ? '' : inputValue(range[bound], decimals)])
  ) as Record<Bound, string>
}

type Duration = keyof Schedule
const DURATIONS: { name: Duration; label: string }[] = [
  { name: 'measureEveryDays', label: 'schedule.dialog.every' },
  { name: 'staleAfterDays', label: 'schedule.dialog.stale' },
]

function durationFields(schedule: Schedule) {
  return Object.fromEntries(
    DURATIONS.map(({ name }) => [name, schedule[name] === null ? '' : String(schedule[name])])
  ) as Record<Duration, string>
}

/**
 * The fields start from the saved values each time the dialog opens.
 */
const bounds = ref(boundFields(props.trackedMeasure.targetRange))
const durations = ref(durationFields(props.trackedMeasure.schedule))
watch(open, (isOpen) => {
  if (isOpen) {
    bounds.value = boundFields(props.trackedMeasure.targetRange)
    durations.value = durationFields(props.trackedMeasure.schedule)
  }
})

function useRecommended() {
  bounds.value = boundFields(props.trackedMeasure.recommendedTargetRange)
}

function useDefaultSchedule() {
  durations.value = durationFields(props.trackedMeasure.defaultSchedule)
}

const groups: { legend: string; bounds: [Bound, Bound] }[] = [
  { legend: 'target_ranges.dialog.target', bounds: ['targetMin', 'targetMax'] },
  { legend: 'target_ranges.dialog.alert', bounds: ['alertMin', 'alertMax'] },
]
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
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

        <section class="flex flex-col gap-3" aria-labelledby="ranges-title">
          <div class="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <h3 id="ranges-title" class="font-medium">{{ t('target_ranges.dialog.ranges') }}</h3>
            <Button
              v-if="hasBounds(props.trackedMeasure.recommendedTargetRange)"
              type="button"
              variant="outline"
              size="sm"
              @click="useRecommended"
            >
              {{ t('target_ranges.dialog.recommended') }}
            </Button>
          </div>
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
                  v-model="bounds[bound]"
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
        </section>

        <Separator />

        <section class="flex flex-col gap-3" aria-labelledby="schedule-title">
          <div class="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <h3 id="schedule-title" class="font-medium">{{ t('schedule.dialog.title') }}</h3>
            <Button
              v-if="hasDurations(props.trackedMeasure.defaultSchedule)"
              type="button"
              variant="outline"
              size="sm"
              @click="useDefaultSchedule"
            >
              {{ t('schedule.dialog.defaults') }}
            </Button>
          </div>
          <Field
            v-for="duration in DURATIONS"
            :key="duration.name"
            :data-invalid="!!errors[duration.name]"
          >
            <FieldLabel :for="`schedule-${duration.name}`">{{ t(duration.label) }}</FieldLabel>
            <div class="flex items-center gap-2">
              <Input
                :id="`schedule-${duration.name}`"
                v-model="durations[duration.name]"
                :name="duration.name"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                class="w-20"
                :aria-describedby="`schedule-${duration.name}-unit`"
                :aria-invalid="!!errors[duration.name]"
              />
              <span :id="`schedule-${duration.name}-unit`" class="text-sm text-muted-foreground">{{
                t('schedule.dialog.days')
              }}</span>
            </div>
            <FieldError :errors="[errors[duration.name]]" />
          </Field>
        </section>

        <DialogFooter>
          <Button type="button" variant="outline" @click="open = false">
            {{ t('target_ranges.dialog.cancel') }}
          </Button>
          <Button type="submit" :disabled="processing">
            {{ t('target_ranges.dialog.submit') }}
          </Button>
        </DialogFooter>
      </Form>
    </DialogContent>
  </Dialog>
</template>
