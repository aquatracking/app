<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { ImagePlus, Images } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import { Head, InfiniteScroll } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import LinkTabs from '~/components/link_tabs.vue'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import type { Scroll } from '@adonisjs/inertia/types'
import PageHeader from '~/components/page_header.vue'
import FloatingButton from '~/components/floating_button.vue'
import PhotoViewer from '~/components/photos/photo_viewer.vue'
import { Alert, AlertDescription } from '~/components/ui/alert'
import PhotoThumbnail from '~/components/photos/photo_thumbnail.vue'
import AddPhotosDialog from '~/components/photos/add_photos_dialog.vue'
import { PHOTO_PROPS, usePhotosPage } from '~/composables/use_photos_page'
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from '~/components/ui/empty'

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
  photo: Data.Photo.Variants['withLogEntry'] | null
  neighbours: { previousId: string | null; nextId: string | null } | null
}>()

const { t } = useI18n()
const { formatDay, formatMonth } = useDates()
const {
  gridKey,
  photoQs,
  onOpened,
  showPhoto,
  close,
  setInGallery,
  remove,
  onEdited,
  onCoverChanged,
  reloadGrid,
} = usePhotosPage(props)

const adding = useTemplateRef('adding')

const tabs = computed(() =>
  (['gallery', 'hidden'] as const).map((tab) => ({
    label: t(`photos.tabs.${tab}`),
    href: urlFor(
      'photos.index',
      { id: props.vivarium.id },
      tab === 'hidden' ? { qs: { tab } } : {}
    ),
    current: props.tab === tab,
  }))
)

const months = computed(() => {
  const groups = new Map<string, Data.Photo[]>()
  for (const photo of props.photos.data) {
    const month = photo.takenOn.slice(0, 7)
    groups.set(month, [...(groups.get(month) ?? []), photo])
  }
  return [...groups].map(([month, photos]) => ({ month, photos }))
})

const emptyText = computed(() => {
  if (props.tab === 'hidden') return t('photos.empty.hidden')
  return t(props.hasHidden ? 'photos.empty.gallery' : 'photos.empty.none')
})
</script>

<template>
  <Head :title="`${t('photos.title')} · ${props.vivarium.name}`" />
  <div class="flex flex-col gap-6">
    <PageHeader :title="t('photos.title')">
      <template v-if="!props.vivarium.isArchived" #actions>
        <FloatingButton @click="adding?.choose()">
          <ImagePlus />{{ t('photos.add') }}
        </FloatingButton>
      </template>
    </PageHeader>

    <LinkTabs
      v-if="props.hasHidden || props.tab === 'hidden'"
      same-page
      :label="t('photos.tabs.label')"
      :tabs="tabs"
    />

    <Alert v-if="props.coverHint && props.tab === 'gallery'" data-cover-hint>
      <AlertDescription>{{ t('photos.cover_hint') }}</AlertDescription>
    </Alert>

    <Empty v-if="props.photos.data.length === 0">
      <EmptyHeader>
        <EmptyMedia><Images /></EmptyMedia>
        <EmptyTitle>{{ emptyText }}</EmptyTitle>
      </EmptyHeader>
      <EmptyContent v-if="props.tab === 'gallery' && !props.vivarium.isArchived">
        <Button variant="secondary" data-empty-action @click="adding?.choose()">
          {{ t('photos.add') }}
        </Button>
      </EmptyContent>
    </Empty>

    <InfiniteScroll
      v-else
      :key="gridKey"
      data="photos"
      only-next
      preserve-url
      :buffer="600"
      class="flex flex-col gap-6"
    >
      <section
        v-for="group in months"
        :key="group.month"
        class="flex flex-col gap-2"
        :data-month="group.month"
      >
        <h2 class="text-lg font-semibold">{{ formatMonth(group.photos[0].takenOn) }}</h2>
        <ul class="grid grid-cols-3 gap-1.5 md:grid-cols-4 md:gap-2 lg:grid-cols-5 xl:grid-cols-6">
          <li v-for="item in group.photos" :key="item.id">
            <Link
              :href="urlFor('photos.index', { id: props.vivarium.id }, { qs: photoQs(item.id) })"
              :only="PHOTO_PROPS"
              preserve-state
              preserve-scroll
              class="block rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring"
              :aria-label="item.caption ?? t('photos.photo_of', { date: formatDay(item.takenOn) })"
              :aria-describedby="
                props.vivarium.coverId === item.id ? `cover-${item.id}` : undefined
              "
              :data-photo="item.id"
              @success="(page) => onOpened(item.id, page)"
            >
              <PhotoThumbnail :src="item.thumbnailUrl">
                <Badge
                  v-if="props.vivarium.coverId === item.id"
                  :id="`cover-${item.id}`"
                  variant="solid"
                  class="absolute bottom-1.5 left-1.5"
                >
                  {{ t('photos.cover') }}
                </Badge>
              </PhotoThumbnail>
            </Link>
          </li>
        </ul>
      </section>
      <template #next="{ loading, failed, fetch }">
        <p v-if="loading" class="py-6 text-center text-muted-foreground" role="status">
          {{ t('photos.more.loading') }}
        </p>
        <div v-else-if="failed" class="flex flex-col items-center gap-3 py-6" role="alert">
          <p>{{ t('photos.more.failed') }}</p>
          <Button variant="secondary" @click="fetch()">{{ t('photos.more.retry') }}</Button>
        </div>
      </template>
    </InfiniteScroll>
  </div>

  <PhotoViewer
    v-if="props.photo"
    :vivarium="props.vivarium"
    :photo="props.photo"
    :neighbours="props.neighbours"
    @close="close"
    @show="showPhoto"
    @gallery="(inGallery) => props.photo && setInGallery(props.photo, inGallery)"
    @delete="props.photo && remove(props.photo)"
    @edited="onEdited"
    @cover-changed="onCoverChanged"
  />
  <AddPhotosDialog
    v-if="!props.vivarium.isArchived"
    ref="adding"
    :vivarium-id="props.vivarium.id"
    @added="reloadGrid()"
  />
</template>
