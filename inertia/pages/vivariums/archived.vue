<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import { Archive } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import VivariumCard from '~/components/vivariums/vivarium_card.vue'
import PageHeader from '~/components/page_header.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '~/components/ui/empty'

defineOptions({ layout: AppLayout })

const props = defineProps<{ vivariums: Data.Vivarium.Variants['forCard'][] }>()

const { t } = useI18n()
</script>

<template>
  <Head :title="t('vivariums.archived_title')" />
  <PageHeader :title="t('vivariums.archived_title')" />
  <Empty v-if="props.vivariums.length === 0">
    <EmptyHeader>
      <EmptyMedia><Archive /></EmptyMedia>
      <EmptyDescription>{{ t('vivariums.archived_empty') }}</EmptyDescription>
    </EmptyHeader>
  </Empty>
  <ul
    v-else
    class="divide-y lg:grid lg:grid-cols-2 lg:gap-x-6.5 lg:gap-y-7.5 lg:divide-y-0 xl:grid-cols-3"
  >
    <li v-for="vivarium in props.vivariums" :key="vivarium.id">
      <VivariumCard :vivarium="vivarium" heading="h2" />
    </li>
  </ul>
</template>
