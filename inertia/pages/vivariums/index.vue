<script setup lang="ts">
import { Archive, CalendarDays, ChevronRight, LogOut, Plus, Shield, UserRound } from '@lucide/vue'
import { Head, usePage } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useLiveUpdates } from '~/composables/use_live_updates'
import { LONG_OVERDUE_DAYS } from '~/composables/use_routine'
import VivariumMini from '~/components/vivariums/vivarium_mini.vue'
import VivariumTank from '~/components/vivariums/vivarium_tank.vue'
import VivariumCard from '~/components/vivariums/vivarium_card.vue'
import PageHeader from '~/components/page_header.vue'
import { DropdownMenuItem, DropdownMenuSeparator } from '~/components/ui/dropdown-menu'

defineOptions({ layout: AppLayout })

/**
 * Home page (docs/features/19-interface-redesign.md, "Accueil"): the
 * "To do" list of the vivariums with a task or a planned entry due, or
 * tracked measures stale or to measure, when there are some, with a link
 * to the global agenda, then the cards of the vivariums in service. From
 * 1024 px, the list is a column on the right that stays in sight, and
 * without it the cards take the whole width; below, it comes first.
 *
 * A line is a single link: to the "To do" page of its vivarium when it
 * has a task or a planned entry ("See"), else to its dashboard with the
 * "Add" window open on a reading ("?add=reading", "Reading"). The "⋯"
 * menu has the archived vivariums and, on mobile, what the sidebar has
 * on desktop.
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
 * What is due on a line, after what is overdue: "1 today", "1 stale" and
 * "2 due", without the zeros.
 */
function marks(vivarium: Data.Vivarium.Variants['forTodo']) {
  const { todayCount, staleCount, dueCount } = vivarium
  return [
    todayCount > 0 && t('routine.home.today', { count: todayCount }),
    staleCount > 0 && t('schedule.counts.stale', { count: staleCount }),
    dueCount > 0 && t('schedule.counts.due', { count: dueCount }),
  ].filter((mark): mark is string => typeof mark === 'string')
}

/**
 * Whether the line opens the "To do" page: it has more than measures.
 */
function hasRoutine(vivarium: Data.Vivarium.Variants['forTodo']) {
  return vivarium.overdueCount + vivarium.todayCount > 0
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

  <div v-if="props.vivariums.length === 0" class="mx-auto w-full max-w-155">
    <VivariumTank
      :vivarium="{
        kind: 'aquarium',
        waterType: 'fresh',
        imageUrl: null,
        tankShape: 9 / 4,
        framing: null,
      }"
      size="large"
      unlit
    />
    <div class="flex cabinet flex-col items-center px-4 py-9 text-center text-balance">
      <h2 class="font-semibold">{{ t('vivariums.empty.title') }}</h2>
      <p class="text-muted-foreground">{{ t('vivariums.empty.description') }}</p>
      <Button as-child class="mt-4.5">
        <Link route="vivariums.create"><Plus />{{ t('vivariums.create') }}</Link>
      </Button>
    </div>
  </div>

  <div
    v-else
    class="flex flex-col gap-6"
    :class="{
      'lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-9': props.todo.length > 0,
    }"
  >
    <section
      v-if="props.todo.length > 0"
      class="lg:sticky lg:top-7 lg:col-start-2 lg:row-start-1"
      aria-labelledby="todo-title"
    >
      <div class="flex h-11 items-center justify-between gap-2">
        <h2 id="todo-title" class="text-lg font-semibold">{{ t('schedule.todo.title') }}</h2>
        <Link
          route="agenda.index"
          class="-mr-2 flex h-11 items-center rounded-lg px-2 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          data-agenda-link
          >{{ t('routine.home.agenda') }}</Link
        >
      </div>
      <ul class="divide-y overflow-hidden rounded-drawer border bg-card">
        <li v-for="vivarium in props.todo" :key="vivarium.id" data-todo>
          <Link
            :route="hasRoutine(vivarium) ? 'todo.index' : 'vivariums.show'"
            :params="{ id: vivarium.id }"
            :qs="hasRoutine(vivarium) ? undefined : { add: 'reading' }"
            class="flex min-h-16 items-center gap-3 px-4 py-2.25 transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <VivariumMini :vivarium="vivarium" class="size-10" />
            <span class="flex min-w-0 flex-1 flex-col items-start">
              <span class="font-medium wrap-anywhere">{{ vivarium.name }}</span>
              <Badge
                v-if="vivarium.overdueDays !== null"
                as="span"
                :variant="vivarium.overdueDays > LONG_OVERDUE_DAYS ? 'solid' : 'secondary'"
                data-mark
                >{{
                  t('routine.home.overdue', {
                    count: vivarium.overdueCount,
                    days: vivarium.overdueDays,
                  })
                }}</Badge
              >
              <span
                v-if="marks(vivarium).length > 0"
                class="text-sm text-muted-foreground *:not-first:before:content-['_·_']"
              >
                <span v-for="mark in marks(vivarium)" :key="mark" data-mark>{{ mark }}</span>
              </span>
            </span>
            <span
              class="flex min-w-17 shrink-0 items-center justify-end gap-1 text-sm text-muted-foreground"
            >
              {{ hasRoutine(vivarium) ? t('routine.home.see') : t('log.reading')
              }}<ChevronRight class="-mr-1 size-4.5" aria-hidden="true" />
            </span>
          </Link>
        </li>
      </ul>
    </section>

    <section aria-labelledby="in-service-title">
      <h2 id="in-service-title" class="flex min-h-11 items-center text-lg font-semibold">
        {{ t('vivariums.in_service', { count: props.vivariums.length }) }}
      </h2>
      <ul
        class="divide-y lg:grid lg:gap-x-6.5 lg:gap-y-7.5 lg:divide-y-0"
        :class="props.todo.length > 0 ? 'min-[75rem]:grid-cols-2' : 'lg:grid-cols-2 xl:grid-cols-3'"
      >
        <li v-for="vivarium in props.vivariums" :key="vivarium.id" class="min-w-0">
          <VivariumCard :vivarium="vivarium" />
        </li>
      </ul>
    </section>
  </div>
</template>
