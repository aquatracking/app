<script setup lang="ts">
import { Repeat } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { LOG_ICONS, useLog } from '~/composables/use_log'
import type { EntryItem } from '~/composables/use_activity'
import { usePopulation } from '~/composables/use_population'
import LogEntryActions from '~/components/log_entries/log_entry_actions.vue'

/**
 * An entry of the log in the activity (docs/features/20-activity.md):
 * what was done, its time, its comment in full, and its author on a
 * shared vivarium. The name of an inhabitant leads to its page.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'isArchived'>
  entry: EntryItem
  qs: Record<string, string>
}>()
const emit = defineEmits<{ edit: [] }>()

const { t } = useI18n()
const { formatTime } = useDates()
const { categoryLabel, entryDetails } = useLog()
const { movementLabel, quantityDetails } = usePopulation()
</script>

<template>
  <li class="flex items-start gap-3 px-4 py-3" :data-entry="props.entry.id">
    <component
      :is="LOG_ICONS[props.entry.category]"
      class="mt-1 size-4 shrink-0 text-muted-foreground"
      aria-hidden="true"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <p class="flex flex-wrap items-baseline gap-x-2">
        <span v-if="props.entry.inhabitant" class="min-w-0 wrap-anywhere" data-details
          ><span class="font-medium">{{ movementLabel(props.entry.movement!) }}</span> ·
          <Link
            route="inhabitants.show"
            :params="{ id: props.vivarium.id, inhabitantId: props.entry.inhabitant.id }"
            class="underline underline-offset-4"
            >{{ props.entry.inhabitant.displayName }}</Link><template
            v-if="quantityDetails(props.entry)"
          >
            · {{ quantityDetails(props.entry) }}</template
          >
        </span>
        <span v-else class="font-medium">{{ categoryLabel(props.entry.category) }}</span>
        <template v-if="!props.entry.inhabitant && entryDetails(props.entry)">
          <span class="text-muted-foreground" aria-hidden="true">–</span>
          <span class="min-w-0 wrap-anywhere" data-details>{{ entryDetails(props.entry) }}</span>
        </template>
        <time :datetime="props.entry.occurredAt" class="text-sm text-muted-foreground">{{
          formatTime(props.entry.occurredAt)
        }}</time>
        <span v-if="props.entry.recurringTaskId" class="self-center" data-linked>
          <Repeat class="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span class="sr-only">{{ t('routine.completes.linked') }}</span>
        </span>
      </p>
      <p v-if="props.entry.comment" class="text-sm wrap-anywhere whitespace-pre-line">
        {{ props.entry.comment }}
      </p>
      <p v-if="props.entry.author" class="text-sm text-muted-foreground" data-author>
        {{ t('log.author', { name: props.entry.author.name ?? t('log.deleted_account') }) }}
      </p>
    </div>
    <LogEntryActions
      v-if="!props.vivarium.isArchived"
      :vivarium="props.vivarium"
      :entry="props.entry"
      :qs="props.qs"
      @edit="emit('edit')"
    />
  </li>
</template>
