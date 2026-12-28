<script setup lang="ts">
import { computed, ref, type HTMLAttributes } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { Ellipsis, LogOut, Shield, UserRound } from '@lucide/vue'
import { urlFor } from '~/client'
import type { Data } from '@generated/data'
import type { Section } from '#helpers/navigation'
import { useI18n } from '~/composables/use_i18n'
import { useSections } from '~/composables/use_sections'
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '~/components/ui/drawer'

/**
 * "More", the last entry of the bottom bar, and the sheet it opens
 * (docs/features/19-interface-redesign.md, "Navigation"): the other
 * sections of the vivarium, then what concerns them all and the account.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  section: Section | null
  class?: HTMLAttributes['class']
}>()

const { t } = useI18n()
const page = usePage()
const { sectionItems, globalItems } = useSections()

const open = ref(false)

const isCurrent = computed(
  () => props.section === 'population' || props.section === 'photos' || props.section === 'settings'
)

const groups = computed(() => {
  const { population, photos, settings } = sectionItems(props.vivarium)
  return [
    {
      title: props.vivarium.name,
      items: [
        { ...population, current: props.section === 'population' },
        { ...photos, current: props.section === 'photos' },
        { ...settings, current: props.section === 'settings' },
      ],
    },
    {
      title: t('navigation.all_vivariums'),
      items: [
        globalItems().agenda,
        ...(page.props.user?.isAdmin
          ? [{ label: t('admin.title'), icon: Shield, href: urlFor('admin.users.index') }]
          : []),
        { label: t('profile.title'), icon: UserRound, href: urlFor('profile.edit') },
      ].map((item) => ({ ...item, current: false })),
    },
  ]
})

const ROW =
  'flex min-h-15 w-full items-center gap-3 rounded-lg px-3 text-left text-base font-medium outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-5.5 [&_svg]:shrink-0'
</script>

<template>
  <Drawer v-model:open="open">
    <DrawerTrigger as-child>
      <button type="button" :class="props.class" :aria-current="isCurrent ? 'true' : undefined">
        <Ellipsis class="size-6" />
        <span>{{ t('navigation.bar.more') }}</span>
      </button>
    </DrawerTrigger>
    <DrawerContent :aria-describedby="undefined">
      <DrawerHeader>
        <DrawerTitle>{{ t('navigation.bar.more') }}</DrawerTitle>
      </DrawerHeader>
      <div
        class="flex min-h-0 flex-col gap-4 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <nav v-for="(group, index) in groups" :key="index" :aria-label="group.title">
          <p class="truncate px-3 pb-1 text-sm font-medium text-muted-foreground">
            {{ group.title }}
          </p>
          <ul>
            <li v-for="item in group.items" :key="item.href">
              <Link
                :href="item.href"
                :class="[ROW, { 'bg-accent font-semibold': item.current }]"
                :aria-current="item.current ? 'page' : undefined"
                @click="open = false"
              >
                <component :is="item.icon" />{{ item.label }}
              </Link>
            </li>
            <li v-if="index === groups.length - 1">
              <Link route="session.destroy" as="button" :class="ROW" @click="open = false">
                <LogOut />{{ t('auth.logout') }}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </DrawerContent>
  </Drawer>
</template>
