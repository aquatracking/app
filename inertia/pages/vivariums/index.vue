<script setup lang="ts">
import { Archive, Fish, Plus } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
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

const props = defineProps<{
  vivariums: Data.Vivarium.Variants['forCard'][]
  hasArchived: boolean
}>()

const { t } = useI18n()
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
