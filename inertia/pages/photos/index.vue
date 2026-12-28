<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import type { Scroll } from '@adonisjs/inertia/types'
import PageHeader from '~/components/page_header.vue'

defineOptions({ layout: AppLayout })

/**
 * Photos of a vivarium (docs/features/22-gallery.md).
 *
 * "photos" arrives by batches ("?after=", merged by id): the most recent
 * first, their months being those of "takenOn", a day without time zone.
 * "photo" is the one in full screen ("?photo="), null without any, and
 * "neighbours" those before and after it in its tab: a partial visit asks
 * for ['tab', 'photo', 'neighbours'] and leaves the batches as they are.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  tab: 'gallery' | 'hidden'
  hasHidden: boolean
  coverHint: boolean
  photos: Scroll<Data.Photo>
  photo: Data.Photo | null
  neighbours: { previousId: string | null; nextId: string | null } | null
}>()

const { t } = useI18n()
</script>

<template>
  <Head :title="`${t('photos.title')} · ${props.vivarium.name}`" />
  <PageHeader :title="t('photos.title')" />
</template>
