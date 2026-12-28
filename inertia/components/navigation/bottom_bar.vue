<script setup lang="ts">
import { cn } from 'cn'
import { computed } from 'vue'
import { Plus } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import type { Section } from '#helpers/navigation'
import { useI18n } from '~/composables/use_i18n'
import { useSections } from '~/composables/use_sections'
import DueText from '~/components/navigation/due_text.vue'
import MoreSheet from '~/components/navigation/more_sheet.vue'
import VivariumMini from '~/components/vivariums/vivarium_mini.vue'

/**
 * Bottom bar of the pages of a vivarium on a mobile screen
 * (docs/adr/0017-barre-du-bas-et-sections-regroupees.md): its dashboard,
 * "To do" with the number due, "Add", "Activity" and "More". An archived
 * vivarium has no "Add". The layout places it.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  section: Section | null
  due: number | null
}>()
const emit = defineEmits<{ add: [] }>()

const { t } = useI18n()
const { sectionItems } = useSections()
const items = computed(() => sectionItems(props.vivarium))

const ENTRY =
  'relative flex h-16 w-full flex-col items-center justify-center gap-1 rounded-lg px-1 text-[0.78rem] font-medium text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50'
const CURRENT = 'font-bold text-foreground'

const entryClass = (current: boolean) => cn(ENTRY, current && CURRENT)
const currentPage = (section: Section) => (props.section === section ? 'page' : undefined)
</script>

<template>
  <nav :aria-label="t('navigation.bar.label')" data-bottom-bar>
    <ul class="grid auto-cols-fr grid-flow-col">
      <li>
        <Link
          :href="items.dashboard.href"
          :class="entryClass(props.section === 'dashboard')"
          :aria-current="currentPage('dashboard')"
        >
          <VivariumMini :vivarium="props.vivarium" class="size-6" />
          <span>{{ t('navigation.bar.dashboard') }}</span>
        </Link>
      </li>
      <li>
        <Link
          :href="items.todo.href"
          :class="entryClass(props.section === 'todo')"
          :aria-current="currentPage('todo')"
        >
          <component :is="items.todo.icon" class="size-6" />
          <span
            v-if="props.due"
            class="absolute top-1.5 left-[calc(50%+5px)] flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1.5 text-xs font-bold text-background tabular-nums ring-2 ring-card"
            aria-hidden="true"
            >{{ props.due }}</span
          >
          <span>{{ items.todo.label }}<DueText :due="props.due" /></span>
        </Link>
      </li>
      <li v-if="!props.vivarium.isArchived">
        <button
          type="button"
          :class="cn(ENTRY, 'font-semibold text-foreground')"
          aria-haspopup="dialog"
          data-add
          @click="emit('add')"
        >
          <span
            class="-my-1 flex h-8 w-13 items-center justify-center rounded-full bg-primary text-primary-foreground"
            ><Plus class="size-5.5"
          /></span>
          <span>{{ t('log.add') }}</span>
        </button>
      </li>
      <li>
        <Link
          :href="items.activity.href"
          :class="entryClass(props.section === 'activity')"
          :aria-current="currentPage('activity')"
        >
          <component :is="items.activity.icon" class="size-6" />
          <span>{{ items.activity.label }}</span>
        </Link>
      </li>
      <li>
        <MoreSheet
          :vivarium="props.vivarium"
          :section="props.section"
          :class="
            entryClass(
              props.section === 'population' ||
                props.section === 'photos' ||
                props.section === 'settings'
            )
          "
        />
      </li>
    </ul>
  </nav>
</template>
