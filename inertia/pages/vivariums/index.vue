<script setup lang="ts">
import {
  Archive,
  CalendarDays,
  ChevronRight,
  Fish,
  LogOut,
  Plus,
  Shield,
  UserRound,
} from '@lucide/vue'
import { Head, usePage } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { cn } from 'cn'
import { Button, buttonVariants } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useLiveUpdates } from '~/composables/use_live_updates'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'
import VivariumCard from '~/components/vivariums/vivarium_card.vue'
import PageHeader from '~/components/page_header.vue'
import { DropdownMenuItem, DropdownMenuSeparator } from '~/components/ui/dropdown-menu'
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
 * list of those with a task or a planned entry due, or tracked measures
 * stale or to measure, when there are some
 * (docs/features/14-measure-schedule.md, docs/features/15-routine.md),
 * followed by a link to the global agenda. A line is a single link: to
 * the "To do" page of its vivarium when it has a task or a planned entry
 * ("See"), else to its dashboard with the "Add" window open on a reading
 * ("?add=reading", "Reading"). Its label looks like a button without
 * being one. The "⋯" menu has the archived vivariums and, on mobile, what
 * the sidebar has on desktop.
 */
const props = defineProps<{
  vivariums: Data.Vivarium.Variants['forCard'][]
  todo: Data.Vivarium.Variants['forTodo'][]
  archivedCount: number
}>()

const { t } = useI18n()
const page = usePage()

/**
 * The cards and the "To do" list follow every change of the vivariums
 * (docs/features/16-live-updates.md).
 */
useLiveUpdates({ props: () => ['vivariums', 'todo'] })

/**
 * The tasks and planned entries of a line by their title, then its types
 * by their short label, grouped by mark, one mark a line: "overdue: Water
 * change", "today: Rinse the filter", "stale: NO₃", "due: pH, KH". The
 * tasks come in the order of the server, the most overdue first.
 */
function markLines(vivarium: Data.Vivarium.Variants['forTodo']) {
  const labels = (codes: string[]) =>
    codes.map((code) => t(`measure_types.${code}.short`)).join(', ')
  const titles = (status: string) =>
    vivarium.dueTasks.filter(({ mark }) => mark.status === status).map(({ title }) => title)
  const overdue = titles('overdue')
  const today = titles('today')
  return [
    overdue.length > 0 && t('routine.home.overdue', { titles: overdue.join(', ') }),
    today.length > 0 && t('routine.home.today', { titles: today.join(', ') }),
    vivarium.staleTypes.length > 0 &&
      t('schedule.todo.stale', { types: labels(vivarium.staleTypes) }),
    vivarium.dueTypes.length > 0 && t('schedule.todo.due', { types: labels(vivarium.dueTypes) }),
  ].filter((line): line is string => typeof line === 'string')
}
</script>

<template>
  <Head :title="t('vivariums.title')" />
  <PageHeader :title="t('vivariums.title')" :mobile-menu="props.archivedCount === 0">
    <template v-if="props.vivariums.length > 0" #actions>
      <Button as-child>
        <Link route="vivariums.create"><Plus />{{ t('vivariums.create') }}</Link>
      </Button>
    </template>
    <template #menu>
      <DropdownMenuItem class="md:hidden" as-child>
        <Link route="agenda.index"><CalendarDays />{{ t('navigation.agenda') }}</Link>
      </DropdownMenuItem>
      <DropdownMenuItem v-if="props.archivedCount > 0" as-child>
        <Link route="vivariums.archived"
          ><Archive />{{ t('vivariums.archived_link', { count: props.archivedCount }) }}</Link
        >
      </DropdownMenuItem>
      <DropdownMenuItem v-if="page.props.user?.isAdmin" class="md:hidden" as-child>
        <Link route="admin.users.index"><Shield />{{ t('admin.title') }}</Link>
      </DropdownMenuItem>
      <DropdownMenuSeparator class="md:hidden" />
      <DropdownMenuItem class="md:hidden" as-child>
        <Link route="profile.edit"><UserRound />{{ t('profile.title') }}</Link>
      </DropdownMenuItem>
      <DropdownMenuItem class="md:hidden" as-child>
        <Link route="session.destroy" as="button" class="w-full"
          ><LogOut />{{ t('auth.logout') }}</Link
        >
      </DropdownMenuItem>
    </template>
  </PageHeader>

  <section
    v-if="props.todo.length > 0"
    class="overflow-hidden rounded-xl border"
    aria-labelledby="todo-title"
  >
    <div class="flex items-center justify-between gap-2 border-b px-4 py-2">
      <h2 id="todo-title" class="text-sm font-semibold">{{ t('schedule.todo.title') }}</h2>
      <Button variant="ghost" as-child class="-mr-4">
        <Link route="agenda.index" data-agenda-link>{{ t('routine.home.agenda') }}</Link>
      </Button>
    </div>
    <ul class="divide-y">
      <li v-for="vivarium in props.todo" :key="vivarium.id" data-todo>
        <Link
          v-if="vivarium.dueTasks.length > 0"
          route="todo.index"
          :params="{ id: vivarium.id }"
          class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span class="size-10 shrink-0 overflow-hidden rounded-lg">
            <VivariumPicture :vivarium="vivarium" avatar />
          </span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="font-medium">{{ vivarium.name }}</span>
            <span
              v-for="line in markLines(vivarium)"
              :key="line"
              class="text-sm text-muted-foreground"
              data-mark-line
              >{{ line }}</span
            >
          </span>
          <span :class="cn(buttonVariants({ variant: 'secondary' }), 'shrink-0')">
            {{ t('routine.home.see') }}<ChevronRight />
          </span>
        </Link>
        <Link
          v-else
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
            <span
              v-for="line in markLines(vivarium)"
              :key="line"
              class="text-sm text-muted-foreground"
              data-mark-line
              >{{ line }}</span
            >
          </span>
          <span :class="cn(buttonVariants({ variant: 'secondary' }), 'shrink-0')">
            <Plus />{{ t('log.reading') }}
          </span>
        </Link>
      </li>
    </ul>
  </section>

  <Empty v-if="props.vivariums.length === 0">
    <EmptyHeader>
      <EmptyMedia><Fish /></EmptyMedia>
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
