<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { ChevronLeft, House } from '@lucide/vue'
import { Button } from '~/components/ui/button'
import MoreButton from '~/components/more_button.vue'
import { useI18n } from '~/composables/use_i18n'
import { useOpenVivarium } from '~/composables/use_open_vivarium'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '~/components/ui/breadcrumb'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

/**
 * Header of a page (docs/ui.md): its title, a description and details
 * below ("default"), then at most one primary action ("actions"), last,
 * after the other actions of the page in a "⋯" menu ("menu", made of
 * DropdownMenuItem). A 44 px control may stand as the visible title
 * ("title", the list of the parameters of a chart): the title is then
 * only for screen readers.
 *
 * A detail page gives the page it depends on ("parent"): a breadcrumb on
 * desktop, a link back on mobile. On mobile, the pages outside a vivarium,
 * which have no bar, have the link to the home page beside their title.
 */
const props = defineProps<{
  title: string
  description?: string
  parent?: { label: string; href: string }
  /**
   * On mobile, the title is only for screen readers: the selector shows
   * the name of the vivarium.
   */
  mobileTitleHidden?: boolean
  /**
   * The menu only has entries for a mobile screen.
   */
  mobileMenu?: boolean
}>()

const { t } = useI18n()
const page = usePage()
const vivarium = useOpenVivarium()

const homeLink = computed(() => !vivarium.value && page.component !== 'vivariums/index')
</script>

<template>
  <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
    <div v-if="props.parent" class="-mb-2 w-full">
      <Breadcrumb class="max-md:hidden" :aria-label="t('navigation.breadcrumb')">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink as-child>
              <Link :href="props.parent.href">{{ props.parent.label }}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem class="min-w-0">
            <BreadcrumbPage class="truncate">{{ props.title }}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <Link
        :href="props.parent.href"
        class="-mt-2 -ml-1 inline-flex h-11 items-center gap-1 rounded-lg pr-2 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:hidden"
        data-back
        ><ChevronLeft class="size-4.5" />{{ props.parent.label }}</Link
      >
    </div>
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <div class="flex min-w-0 items-center gap-1">
        <Button v-if="homeLink" variant="ghost" size="icon" class="-my-2 -ml-3 md:hidden" as-child>
          <Link route="vivariums.index" :aria-label="t('navigation.home')" data-home
            ><House
          /></Link>
        </Button>
        <h1
          class="text-2xl font-semibold tracking-tight wrap-anywhere"
          :class="{ 'sr-only': $slots.title, 'max-md:sr-only': props.mobileTitleHidden }"
        >
          {{ props.title }}
        </h1>
        <slot name="title" />
      </div>
      <p v-if="props.description" class="text-muted-foreground">{{ props.description }}</p>
      <slot />
    </div>
    <!-- Raised so that the 44 px buttons are centred on the first line of the title (32 px) -->
    <div
      v-if="$slots.actions || $slots.menu"
      class="flex shrink-0 items-center gap-2"
      :class="{ '-mt-1.5': !$slots.title }"
    >
      <DropdownMenu v-if="$slots.menu">
        <DropdownMenuTrigger as-child>
          <MoreButton
            :label="t('navigation.more_actions')"
            :class="{
              'my-0 mr-0 max-md:[&:has(+[data-floating])]:-mr-3.5 max-md:[&:has(+[data-add])]:-mr-3.5':
                $slots.actions,
              'md:hidden': props.mobileMenu,
            }"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="min-w-48">
          <slot name="menu" />
        </DropdownMenuContent>
      </DropdownMenu>
      <slot name="actions" />
    </div>
  </header>
</template>
