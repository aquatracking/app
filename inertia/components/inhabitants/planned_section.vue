<script setup lang="ts">
import { computed, type HTMLAttributes, ref } from 'vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import type { WindowReturn } from '~/composables/use_window_return'
import { agendaItemKey } from '~/composables/use_routine'
import { Card } from '~/components/ui/card'
import AgendaRow from '~/components/routine/agenda_row.vue'
import PlanDialog, { type PlanEditing } from '~/components/routine/plan_dialog.vue'
import CompleteDialog, { type Completing } from '~/components/routine/complete_dialog.vue'

/**
 * The "Planned" section of the population and of the page of an
 * inhabitant (docs/features/17-population.md, "Prévu d'un habitant"):
 * the lines of the "To do" page, with their date, their round to check and
 * their "⋯" menu, which open the windows of that page and come back to
 * this one. Hidden without line; read-only on an archived vivarium. The
 * windows stay when the last line goes: they give the focus back.
 */
const props = defineProps<{
  items: Data.AgendaItem[]
  vivarium: Pick<Data.Vivarium, 'id' | 'name' | 'volumeLiters' | 'isArchived'>
  today: string
  returnTo: WindowReturn
  /**
   * Its place on the page.
   */
  class?: HTMLAttributes['class']
}>()

const { t } = useI18n()

const archived = computed(() => props.vivarium.isArchived)

const planning = ref(false)
const editing = ref<PlanEditing | null>(null)
function edit(item: Data.AgendaItem) {
  if (item.task) editing.value = { kind: 'recurring', template: item.task }
  else if (item.entry) editing.value = { kind: 'planned', template: item.entry }
  planning.value = true
}

const completing = ref<Completing | null>(null)
function complete(item: Data.AgendaItem) {
  const template = item.task ?? item.entry
  if (template) {
    completing.value = {
      kind: item.task ? 'recurring' : 'planned',
      template,
      vivarium: props.vivarium,
    }
  }
}
</script>

<template>
  <section
    v-if="props.items.length > 0"
    class="flex min-w-0 flex-col gap-2"
    :class="props.class"
    aria-labelledby="planned-title"
    data-section="planned"
  >
    <h2 id="planned-title" class="text-lg font-semibold">{{ t('population.planned') }}</h2>
    <Card class="gap-0 py-0 text-base">
      <ul class="divide-y px-4">
        <AgendaRow
          v-for="item in props.items"
          :key="agendaItemKey(item)"
          :item="item"
          dated
          :read-only="archived"
          :link-inhabitant="props.returnTo.from === 'population'"
          :return-to="props.returnTo"
          @done="complete(item)"
          @edit="edit(item)"
        />
      </ul>
    </Card>
  </section>

  <template v-if="!archived">
    <PlanDialog
      v-model:open="planning"
      :today="props.today"
      :editing="editing"
      :return-to="props.returnTo"
    />
    <CompleteDialog
      :completing="completing"
      :return-to="props.returnTo"
      @close="completing = null"
    />
  </template>
</template>
