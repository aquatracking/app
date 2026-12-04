<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { VueDraggable } from 'vue-draggable-plus'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import { Alert, AlertDescription } from '~/components/ui/alert'
import { Form, useRouter } from '@adonisjs/inertia/vue'
import { GripVertical, ListChecks, Plus } from '@lucide/vue'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
import { Field, FieldError, FieldLabel } from '~/components/ui/field'
import PageHeader from '~/components/page_header.vue'
import SettingsSection from '~/components/settings_section.vue'
import { Separator } from '~/components/ui/separator'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '~/components/ui/empty'
import TrackedMeasureLabel from '~/components/tracked_measures/tracked_measure_label.vue'
import TrackedMeasureActions from '~/components/tracked_measures/tracked_measure_actions.vue'

defineOptions({ layout: AppLayout })

/**
 * Tracked measures of a vivarium: add, remove, reorder by drag and drop
 * (touch included) or from the menu of each one. Each move is saved at once.
 * Each one shows its target range and alert limits, set in a dialog
 * (docs/features/10-target-ranges.md); "?edit=<code>" opens that of a
 * type, from its chart. Read-only on an archived vivarium
 * (docs/features/05-tracked-measures.md).
 */
const props = defineProps<{
  vivarium: Data.Vivarium
  trackedMeasures: Data.TrackedMeasure[]
  addableTypes: Data.MeasureType[]
}>()

const { t } = useI18n()
const { typeLabel } = useMeasures()
const router = useRouter()

/**
 * Code of the type whose ranges dialog is open. Read from the URL once
 * mounted, so that SSR and hydration match.
 */
const editing = ref<string | null>(null)
onMounted(() => {
  editing.value = new URLSearchParams(window.location.search).get('edit')
})

/**
 * Opens or closes the ranges dialog of a type. Closing it removes
 * "?edit=" from the URL, keeping the state of Inertia, so that a reload
 * does not open it again.
 */
function setEditing(code: string, open: boolean) {
  editing.value = open ? code : null
  const url = new URL(window.location.href)
  if (!open && url.searchParams.has('edit')) {
    url.searchParams.delete('edit')
    window.history.replaceState(window.history.state, '', url)
  }
}

/**
 * Local copy reordered at once, then reset by the props the server
 * sends back, including after a refused order.
 */
const items = ref([...props.trackedMeasures])
watch(
  () => props.trackedMeasures,
  (trackedMeasures) => (items.value = [...trackedMeasures])
)

function saveOrder() {
  router.put(
    { route: 'tracked_measures.reorder', routeParams: { id: props.vivarium.id } },
    { ids: items.value.map((item) => item.id) },
    { preserveScroll: true }
  )
}

function move(index: number, offset: number) {
  const target = index + offset
  if (target < 0 || target >= items.value.length) {
    return
  }
  const reordered = [...items.value]
  const [item] = reordered.splice(index, 1)
  reordered.splice(target, 0, item)
  items.value = reordered
  saveOrder()
}
</script>

<template>
  <Head :title="t('tracked_measures.title')" />
  <PageHeader :title="t('tracked_measures.title')" />
  <Alert v-if="props.vivarium.isArchived">
    <AlertDescription>{{ t('tracked_measures.archived') }}</AlertDescription>
  </Alert>
  <div>
    <SettingsSection
      :title="t('tracked_measures.list_title')"
      :description="t('tracked_measures.description')"
    >
      <Empty v-if="items.length === 0" class="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon"><ListChecks /></EmptyMedia>
          <EmptyDescription>{{ t('tracked_measures.empty') }}</EmptyDescription>
        </EmptyHeader>
      </Empty>

      <ul v-else-if="props.vivarium.isArchived" class="divide-y rounded-lg border">
        <li v-for="item in items" :key="item.id" class="flex items-center gap-3 px-4 py-3">
          <TrackedMeasureLabel :tracked-measure="item" />
        </li>
      </ul>

      <VueDraggable
        v-else
        v-model="items"
        tag="ul"
        handle="[data-drag-handle]"
        :animation="150"
        class="divide-y rounded-lg border"
        @end="saveOrder"
      >
        <li
          v-for="(item, index) in items"
          :key="item.id"
          class="flex items-center gap-2 bg-background py-2 pr-3 pl-1 first:rounded-t-lg last:rounded-b-lg"
        >
          <!-- Pointer only: screen readers and keyboards use the menu -->
          <span
            data-drag-handle
            class="cursor-grab touch-none p-2 text-muted-foreground"
            aria-hidden="true"
            :title="t('tracked_measures.drag', { name: typeLabel(item.measureType) })"
          >
            <GripVertical class="size-4" />
          </span>
          <TrackedMeasureLabel :tracked-measure="item" />
          <TrackedMeasureActions
            :vivarium-id="props.vivarium.id"
            :tracked-measure="item"
            :first="index === 0"
            :last="index === items.length - 1"
            :editing="editing === item.measureType.code"
            @update:editing="(open) => setEditing(item.measureType.code, open)"
            @move="(offset) => move(index, offset)"
          />
        </li>
      </VueDraggable>
    </SettingsSection>

    <template v-if="!props.vivarium.isArchived">
      <Separator />
      <SettingsSection
        :title="t('tracked_measures.add.label')"
        :description="t('tracked_measures.add_description')"
      >
        <p v-if="props.addableTypes.length === 0" class="text-sm text-muted-foreground">
          {{ t('tracked_measures.add.none') }}
        </p>
        <Form
          v-else
          v-slot="{ errors, processing }"
          route="tracked_measures.store"
          :params="{ id: props.vivarium.id }"
          :options="{ preserveScroll: true }"
          reset-on-success
        >
          <Field :data-invalid="!!errors.code">
            <FieldLabel for="code" class="sr-only">{{
              t('tracked_measures.add.label')
            }}</FieldLabel>
            <div class="flex gap-2">
              <NativeSelect
                id="code"
                name="code"
                class="w-full"
                required
                :aria-invalid="!!errors.code"
              >
                <NativeSelectOption value="">{{
                  t('tracked_measures.add.choose')
                }}</NativeSelectOption>
                <NativeSelectOption
                  v-for="measureType in props.addableTypes"
                  :key="measureType.code"
                  :value="measureType.code"
                >
                  {{ typeLabel(measureType) }}{{ measureType.unit ? ` (${measureType.unit})` : '' }}
                </NativeSelectOption>
              </NativeSelect>
              <Button type="submit" :disabled="processing"
                ><Plus />{{ t('tracked_measures.add.submit') }}</Button
              >
            </div>
            <FieldError :errors="[errors.code]" />
          </Field>
        </Form>
      </SettingsSection>
    </template>
  </div>
</template>
