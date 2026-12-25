<script setup lang="ts">
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { LOG_ICONS } from '~/composables/use_log'
import { useI18n } from '~/composables/use_i18n'
import { useRoutine } from '~/composables/use_routine'
import type { WindowReturn } from '~/composables/use_window_return'
import DueMarkBadge from '~/components/routine/due_mark_badge.vue'
import RoutineActions from '~/components/routine/routine_actions.vue'

/**
 * A line of the "Planned" section of the population
 * (docs/features/17-population.md, "Prévu d'un habitant"), a recurring
 * task or a planned entry: the icon of its category, its title, its
 * comment, its instructions cut to two lines, the summary of its
 * recurrence or its date, and its mark; "Done" and the "⋯" menu.
 * Read-only on an archived vivarium. The lines of the "To do" page are
 * those of AgendaRow.
 */
const props = defineProps<{
  kind: 'recurring' | 'planned'
  task?: Data.RecurringTask | null
  entry?: Data.PlannedEntry | null
  readOnly?: boolean
  /**
   * On the population: the displayed name of its inhabitant, in its
   * title, is a link to its page (docs/features/18-planned-inhabitants.md).
   */
  linkInhabitant?: boolean
  returnTo: WindowReturn
}>()
const emit = defineEmits<{ done: []; edit: [] }>()

const { t } = useI18n()
const { dayLabel } = useRoutine()

const template = computed(() => (props.task ?? props.entry)!)

const details = computed(() => {
  if (props.task) {
    return props.task.summary
  }
  return props.entry!.dueOn ? dayLabel(props.entry!.dueOn) : t('routine.row.no_date')
})

/**
 * The title cut around the displayed name of its inhabitant, when it is
 * a link: null otherwise.
 */
const titleParts = computed(() => {
  const name = template.value.inhabitantName
  if (!props.linkInhabitant || !template.value.inhabitantId || !name) return null
  // The title is « movement or category · name[ · quantity] »: the name
  // follows the first separator, and may itself contain one.
  const title = template.value.title
  const at = title.indexOf(' · ') + ' · '.length
  const rest = title.slice(at)
  if (at < ' · '.length || !(rest === name || rest.startsWith(`${name} · `))) return null
  return {
    before: title.slice(0, at),
    name,
    after: rest.slice(name.length),
  }
})

const mark = computed(() =>
  props.readOnly ? null : (props.task?.mark ?? props.entry?.mark ?? null)
)
const canComplete = computed(
  () => !props.readOnly && (props.kind === 'planned' || (props.task?.canComplete ?? false))
)
</script>

<template>
  <li class="flex items-start gap-3 px-4 py-3" :data-line="props.kind" :data-id="template.id">
    <div class="flex min-w-0 flex-1 items-start gap-3">
      <component
        :is="LOG_ICONS[template.category]"
        class="mt-0.5 size-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span v-if="titleParts" class="font-medium break-words" data-title
            >{{ titleParts.before
            }}<Link
              route="inhabitants.show"
              :params="{ id: template.vivariumId, inhabitantId: template.inhabitantId! }"
              class="underline-offset-4 hover:underline"
              >{{ titleParts.name }}</Link
            >{{ titleParts.after }}</span
          >
          <span v-else class="font-medium break-words" data-title>{{ template.title }}</span>
          <DueMarkBadge v-if="mark" :mark="mark" />
        </p>
        <p v-if="template.comment" class="text-sm break-words whitespace-pre-line">
          {{ template.comment }}
        </p>
        <p
          v-if="template.instructions"
          class="line-clamp-2 text-sm break-words whitespace-pre-line text-muted-foreground"
          data-instructions
        >
          {{ template.instructions }}
        </p>
        <p class="text-sm text-muted-foreground" data-details>{{ details }}</p>
      </div>
    </div>
    <div v-if="!props.readOnly" class="flex shrink-0 items-center gap-2">
      <Button v-if="canComplete" variant="secondary" data-done @click="emit('done')">
        <Check />{{ t('routine.row.done') }}
      </Button>
      <RoutineActions
        :id="template.id"
        :kind="props.kind"
        :vivarium-id="template.vivariumId"
        :title="template.title"
        :deletes-inhabitant="props.entry?.dropDeletesInhabitant ? props.entry.inhabitantName : null"
        :return-to="props.returnTo"
        @edit="emit('edit')"
      />
    </div>
  </li>
</template>
