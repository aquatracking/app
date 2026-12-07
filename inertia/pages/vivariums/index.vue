<script setup lang="ts">
import { Archive, Fish, Plus } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { cn } from 'cn'
import { Button, buttonVariants } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'
import VivariumCard from '~/components/vivariums/vivarium_card.vue'
import PageHeader from '~/components/page_header.vue'
import { DropdownMenuItem } from '~/components/ui/dropdown-menu'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '~/components/ui/empty'

defineOptions({ layout: AppLayout })

/**
 * Home page: above the cards of the vivariums in service, the "To do"
 * list of those with tracked measures stale or to measure, when there
 * are some (docs/features/14-measure-schedule.md). A line is a single
 * link to the dashboard of its vivarium, with the "Add" window open on
 * a reading ("?add=reading"); its "Reading" label looks like a button
 * without being one.
 */
const props = defineProps<{
  vivariums: Data.Vivarium.Variants['forCard'][]
  todo: Data.Vivarium.Variants['forTodo'][]
  hasArchived: boolean
}>()

const { t } = useI18n()

/**
 * The types of a line by their short label, grouped by level: "stale:
 * NO₃ · due: pH, KH".
 */
function typesLabel(vivarium: Data.Vivarium.Variants['forTodo']) {
  const labels = (codes: string[]) =>
    codes.map((code) => t(`measure_types.${code}.short`)).join(', ')
  return [
    vivarium.staleTypes.length > 0 &&
      t('schedule.todo.stale', { types: labels(vivarium.staleTypes) }),
    vivarium.dueTypes.length > 0 && t('schedule.todo.due', { types: labels(vivarium.dueTypes) }),
  ]
    .filter(Boolean)
    .join(' · ')
}
</script>

<template>
  <Head :title="t('vivariums.title')" />
  <PageHeader :title="t('vivariums.title')">
    <template v-if="props.vivariums.length > 0" #actions>
      <Button as-child>
        <Link route="vivariums.create"><Plus />{{ t('vivariums.create') }}</Link>
      </Button>
    </template>
    <template v-if="props.hasArchived" #menu>
      <DropdownMenuItem as-child>
        <Link route="vivariums.archived"><Archive />{{ t('vivariums.archived_link') }}</Link>
      </DropdownMenuItem>
    </template>
  </PageHeader>

  <section
    v-if="props.todo.length > 0"
    class="overflow-hidden rounded-xl border"
    aria-labelledby="todo-title"
  >
    <h2 id="todo-title" class="border-b px-4 py-3 text-sm font-semibold">
      {{ t('schedule.todo.title') }}
    </h2>
    <ul class="divide-y">
      <li v-for="vivarium in props.todo" :key="vivarium.id" data-todo>
        <Link
          route="vivariums.show"
          :params="{ id: vivarium.id }"
          :qs="{ add: 'reading' }"
          class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span class="size-10 shrink-0 overflow-hidden rounded-lg">
            <VivariumPicture :vivarium="vivarium" avatar />
          </span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="font-medium">{{ vivarium.name }}</span>
            <span class="text-sm text-muted-foreground">{{ typesLabel(vivarium) }}</span>
          </span>
          <span :class="cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0')">
            <Plus />{{ t('log.reading') }}
          </span>
        </Link>
      </li>
    </ul>
  </section>

  <Empty v-if="props.vivariums.length === 0" class="border border-dashed">
    <EmptyHeader>
      <EmptyMedia variant="icon"><Fish /></EmptyMedia>
      <EmptyTitle>{{ t('vivariums.empty.title') }}</EmptyTitle>
      <EmptyDescription>{{ t('vivariums.empty.description') }}</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <Button as-child>
        <Link route="vivariums.create"><Plus />{{ t('vivariums.empty.action') }}</Link>
      </Button>
    </EmptyContent>
  </Empty>

  <ul v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    <li v-for="vivarium in props.vivariums" :key="vivarium.id">
      <VivariumCard :vivarium="vivarium" />
    </li>
  </ul>
</template>
