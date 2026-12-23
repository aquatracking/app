<script setup lang="ts">
import { computed, ref } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { Archive, Check, ChevronsUpDown, Fish, Plus } from '@lucide/vue'
import { urlFor } from '~/client'
import type { Data } from '@generated/data'
import { switchRoute } from '#helpers/navigation'
import { Badge } from '~/components/ui/badge'
import { useI18n } from '~/composables/use_i18n'
import { useVivarium } from '~/composables/use_vivarium'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import VivariumMini from '~/components/vivariums/vivarium_mini.vue'
import { SidebarMenuButton } from '~/components/ui/sidebar'

/**
 * The selector (docs/ui.md, "Sélecteur de bac"), in the sidebar or in the
 * top bar of a mobile screen: the open vivarium, archived or not, else
 * "Choose a tank". Its window lists the vivariums in service of the user,
 * and the open one when it is archived, then the archived vivariums and
 * the creation of a vivarium. Choosing one keeps the section of the page.
 */
const props = defineProps<{
  current: Data.Vivarium.Variants['forViewer'] | null
  vivariums?: Data.Vivarium.Variants['forNavigation'][]
  bar?: boolean
}>()

const { t } = useI18n()
const page = usePage()
const { profileLabel, volumeLabel } = useVivarium()

const open = ref(false)

const rows = computed(() => {
  const inService = props.vivariums ?? page.props.navigationVivariums ?? []
  const archived = props.current?.isArchived ? [{ ...props.current }] : []
  return [
    ...inService.map((vivarium) => ({ vivarium, isArchived: false })),
    ...archived.map((vivarium) => ({ vivarium, isArchived: true })),
  ].map(({ vivarium, isArchived }) => ({
    vivarium,
    isArchived,
    isCurrent: vivarium.id === props.current?.id,
    href: urlFor(switchRoute(page.component, { isOwner: vivarium.isOwner, isArchived }), {
      id: vivarium.id,
    }),
  }))
})

const triggerLabel = computed(() =>
  props.current
    ? t('navigation.change_vivarium_from', { name: props.current.name })
    : t('navigation.choose_vivarium')
)

const ROW =
  'flex min-h-15 items-center gap-3 rounded-lg px-3 py-2 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50'
</script>

<template>
  <ResponsiveDialog v-model:open="open" :title="t('navigation.change_vivarium')">
    <template #trigger>
      <button
        v-if="props.bar"
        type="button"
        class="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        :aria-label="triggerLabel"
        data-switcher
      >
        <VivariumMini v-if="props.current" :vivarium="props.current" class="size-8.5" />
        <Fish v-else class="size-6 shrink-0" aria-hidden="true" />
        <span class="min-w-0 truncate text-[1.05rem] font-semibold">{{
          props.current ? props.current.name : t('navigation.choose_vivarium')
        }}</span>
        <ChevronsUpDown class="ml-auto size-4.5 shrink-0 text-muted-foreground" />
      </button>
      <SidebarMenuButton
        v-else
        size="lg"
        class="h-15"
        :aria-label="triggerLabel"
        :title="triggerLabel"
        data-switcher
      >
        <VivariumMini v-if="props.current" :vivarium="props.current" class="size-8!" />
        <span v-else class="flex size-8 shrink-0 items-center justify-center"><Fish /></span>
        <span class="grid flex-1 text-left leading-tight">
          <span class="truncate font-semibold">{{
            props.current ? props.current.name : t('navigation.choose_vivarium')
          }}</span>
          <span v-if="props.current" class="truncate text-xs text-muted-foreground">{{
            props.current.isArchived ? t('navigation.archived') : profileLabel(props.current)
          }}</span>
        </span>
        <ChevronsUpDown class="ml-auto text-muted-foreground" />
      </SidebarMenuButton>
    </template>

    <div class="flex flex-col gap-1">
      <ul v-if="rows.length > 0" class="flex flex-col gap-1 border-b pb-2">
        <li v-for="{ vivarium, isArchived, isCurrent, href } in rows" :key="vivarium.id">
          <Link
            :href="href"
            :class="[ROW, { 'bg-accent': isCurrent }]"
            :aria-current="isCurrent ? 'true' : undefined"
            @click="open = false"
          >
            <VivariumMini :vivarium="vivarium" class="size-10" />
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="truncate text-base font-semibold">{{ vivarium.name }}</span>
              <span class="truncate text-sm text-muted-foreground">
                {{ profileLabel(vivarium)
                }}<template v-if="vivarium.volumeLiters !== null">
                  · {{ volumeLabel(vivarium.volumeLiters) }}</template
                >
              </span>
            </span>
            <Badge v-if="isArchived" variant="outline">{{ t('navigation.archived') }}</Badge>
            <Check v-if="isCurrent" class="size-5 shrink-0" aria-hidden="true" />
          </Link>
        </li>
      </ul>
      <Link
        route="vivariums.archived"
        :class="[ROW, 'text-base font-medium']"
        @click="open = false"
      >
        <Archive class="mx-2.5 size-5 shrink-0" />{{ t('navigation.archived_vivariums') }}
      </Link>
      <Link route="vivariums.create" :class="[ROW, 'text-base font-medium']" @click="open = false">
        <Plus class="mx-2.5 size-5 shrink-0" />{{ t('vivariums.create') }}
      </Link>
    </div>
  </ResponsiveDialog>
</template>
