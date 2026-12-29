<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useLog } from '~/composables/use_log'
import { useNow } from '~/composables/use_now'
import { useI18n } from '~/composables/use_i18n'
import { useChosenPhotos } from '~/composables/use_log_photos'
import { dateIn } from '~/composables/use_vivarium'
import { useMeasures } from '~/composables/use_measures'
import PlanForm from '~/components/routine/plan_form.vue'
import WindowLoading from '~/components/window_loading.vue'
import ReadingForm from '~/components/measures/reading_form.vue'
import { provideWindowData } from '~/composables/use_window_data'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import VivariumMini from '~/components/vivariums/vivarium_mini.vue'
import LogEntryForm from '~/components/log_entries/log_entry_form.vue'
import CategoryField from '~/components/log_entries/category_field.vue'
import { ADD_CHOICES, type AddChoice } from '~/composables/use_add_window'
import { returnQs, type WindowReturn } from '~/composables/use_window_return'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs'

/**
 * The "Add" window of a vivarium
 * (docs/features/19-interface-redesign.md, "Fenêtre « Ajouter »"): a
 * reading, an entry of the log or a plan. The layout holds the one of the
 * open vivarium; the global agenda, that of the vivarium of a line.
 *
 * Without tracked measures, the reading invites to add some instead
 * (docs/features/06-measures.md), or to ask the owner, who alone changes
 * them. With "inhabitant" (its page), "New entry" on this inhabitant
 * (docs/features/17-population.md), without choice.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forNavigation']
  /**
   * The choice the window opens on, a reading by default.
   */
  initialChoice?: AddChoice
  initialCategory?: string
  /**
   * The page to go back to.
   */
  returnTo: WindowReturn
  inhabitant?: string
}>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const page = usePage()
const now = useNow()
const { entryDraft } = useLog()
const { localNow } = useMeasures()
const { data, ready, failure, load } = provideWindowData(() =>
  open.value ? props.vivarium.id : null
)

const today = computed(() => dateIn(now.value, page.props.timezone))
const qs = computed(() => returnQs(props.returnTo))

const choice = ref<AddChoice>('reading')
const occurredAt = ref<string>()

/**
 * What an entry and a plan have in common, kept when the choice or the
 * category changes, like the date and time of a reading and an entry.
 */
const draft = reactive({ ...entryDraft(), category: '' })
const photos = useChosenPhotos()

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    choice.value = props.inhabitant ? 'entry' : (props.initialChoice ?? 'reading')
    occurredAt.value = localNow()
    Object.assign(draft, entryDraft(), {
      category: props.inhabitant ? 'inhabitants' : (props.initialCategory ?? ''),
    })
    photos.reset()
  },
  { immediate: true }
)
// A reading and a plan have no photo
watch(choice, () => photos.reset())

const category = computed(() => data.logCategories?.find(({ code }) => code === draft.category))
const LABELS = {
  reading: 'log.reading',
  entry: 'log.entry_choice',
  plan: 'routine.plan',
} as const
</script>

<template>
  <ResponsiveDialog
    v-model:open="open"
    :title="props.inhabitant ? t('log.new') : t('log.add')"
    :description="props.vivarium.name"
  >
    <template #picture>
      <VivariumMini :vivarium="props.vivarium" class="size-10" />
    </template>
    <Tabs v-if="open" v-model="choice" class="gap-4">
      <TabsList v-if="!props.inhabitant" class="md:w-full" :aria-label="t('log.choice')">
        <TabsTrigger
          v-for="option in ADD_CHOICES"
          :key="option"
          :value="option"
          :data-choice="option"
          >{{ t(LABELS[option]) }}</TabsTrigger
        >
      </TabsList>
      <WindowLoading v-if="!ready" :failure="failure" @retry="load" />
      <template v-else>
        <TabsContent value="reading" class="flex flex-col gap-4">
          <ReadingForm
            v-if="data.readingFields!.length > 0"
            v-model:measured-at="occurredAt"
            :vivarium="props.vivarium"
            :fields="data.readingFields!"
            :qs="qs"
            @success="open = false"
            @cancel="open = false"
          />
          <template v-else>
            <p class="text-sm text-muted-foreground">
              {{
                props.vivarium.isOwner
                  ? t('measures.reading.no_tracked_measures')
                  : t('measures.reading.no_tracked_measures_member')
              }}
            </p>
            <Button v-if="props.vivarium.isOwner" as-child>
              <Link
                route="tracked_measures.index"
                :params="{ id: props.vivarium.id }"
                @click="open = false"
                >{{ t('measures.reading.add_tracked_measures') }}</Link
              >
            </Button>
          </template>
        </TabsContent>
        <TabsContent value="entry" class="flex flex-col gap-4">
          <CategoryField
            v-if="!props.inhabitant"
            v-model="draft.category"
            :categories="data.logCategories!"
          />
          <LogEntryForm
            v-if="category"
            :key="category.code"
            v-model:occurred-at="occurredAt"
            :vivarium="props.vivarium"
            :category="category"
            :draft="draft"
            :qs="qs"
            :inhabitant="props.inhabitant"
            :photos="photos"
            @success="open = false"
            @cancel="open = false"
          />
        </TabsContent>
        <TabsContent value="plan">
          <PlanForm
            :vivarium-id="props.vivarium.id"
            :today="today"
            :draft="draft"
            :return-to="props.returnTo"
            @success="open = false"
            @cancel="open = false"
          />
        </TabsContent>
      </template>
    </Tabs>
  </ResponsiveDialog>
</template>
