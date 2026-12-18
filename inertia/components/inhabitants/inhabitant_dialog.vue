<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { Plus } from '@lucide/vue'
import { router, usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
import { Textarea } from '~/components/ui/textarea'
import { Separator } from '~/components/ui/separator'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import SuggestionInput from '~/components/suggestion_input.vue'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '~/components/ui/field'

/**
 * The window of the card of an inhabitant (docs/features/17-population.md).
 *
 * Without "inhabitant", "New inhabitant", with its button, floating at
 * the bottom of the screen on mobile: "Add" or "Plan"
 * (docs/features/18-planned-inhabitants.md), the card, fauna or flora,
 * then, to add, "How did it arrive?" (an arrival, a birth for the fauna,
 * or already present), its number, date and time, and comment; to plan,
 * "How will it arrive?" (an arrival, a birth for the fauna), its
 * optional number and date, its comment and its instructions. Changing
 * from one to the other keeps what is entered. The species suggests
 * those already entered, loaded when it opens; choosing one pre-fills
 * its scientific name and fauna or flora, as long as the user has not
 * changed them.
 *
 * With "inhabitant", "Edit card": the card alone, filled, without fauna
 * or flora, which does not change.
 *
 * What is entered is kept while the window stays open: after a refusal,
 * or a network error.
 */
const props = defineProps<{
  vivariumId: string
  inhabitant?: Data.Inhabitant
  speciesSuggestions?: Data.SpeciesSuggestion[]
  /**
   * Page of the entries to go back to, for the edited card.
   */
  qs?: Record<string, string | number>
  withoutTrigger?: boolean
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { localNow } = useMeasures()
const page = usePage()

const defaults = () => ({
  mode: 'add' as 'add' | 'plan',
  species: props.inhabitant?.species ?? '',
  scientificName: props.inhabitant?.scientificName ?? '',
  name: props.inhabitant?.name ?? '',
  kind: 'fauna' as 'fauna' | 'flora',
  counted: props.inhabitant?.counted ?? true,
  movement: 'arrival' as 'arrival' | 'birth' | 'census',
  quantity: '',
  occurredAt: localNow(),
  comment: '',
  dueOn: '',
  instructions: '',
  prefilled: { scientificName: '', kind: 'fauna' as 'fauna' | 'flora' },
})
const form = reactive(defaults())

/**
 * Loads the suggestions of species of a new inhabitant, without
 * notification when the network fails.
 */
function loadSuggestions() {
  if (!props.inhabitant && props.speciesSuggestions === undefined) {
    router.reload({ only: ['speciesSuggestions'], onNetworkError: () => false })
  }
}

/**
 * Each opening starts over, and loads the suggestions.
 */
watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    Object.assign(form, defaults())
    loadSuggestions()
  },
  { immediate: true }
)

/**
 * A refused form sends the page again without the suggestions, while the
 * window stays open: they are loaded again.
 */
watch(
  () => props.speciesSuggestions,
  () => {
    if (open.value && Object.keys(page.props.errors ?? {}).length > 0) loadSuggestions()
  }
)

const speciesNames = computed(() => (props.speciesSuggestions ?? []).map(({ species }) => species))

/**
 * Choosing a suggested species pre-fills its scientific name and fauna
 * or flora, while each still holds what was pre-filled.
 */
watch(
  () => form.species,
  (species) => {
    if (props.inhabitant) return
    const entered = species.trim().toLocaleLowerCase()
    const suggestion = props.speciesSuggestions?.find(
      (option) => option.species.toLocaleLowerCase() === entered
    )
    if (!suggestion) return
    if (form.scientificName === '' || form.scientificName === form.prefilled.scientificName) {
      form.scientificName = suggestion.scientificName ?? ''
      form.prefilled.scientificName = form.scientificName
    }
    if (form.kind === form.prefilled.kind) {
      form.kind = suggestion.kind as 'fauna' | 'flora'
      form.prefilled.kind = form.kind
    }
  }
)

const planning = computed(() => form.mode === 'plan')
const movements = computed(() =>
  (['arrival', 'birth', 'census'] as const).filter(
    (movement) =>
      (movement !== 'birth' || form.kind === 'fauna') && (movement !== 'census' || !planning.value)
  )
)
watch(movements, (offered) => {
  if (!offered.includes(form.movement)) form.movement = 'arrival'
})

const title = computed(() =>
  props.inhabitant ? t('population.actions.edit') : t('population.new')
)
</script>

<template>
  <ResponsiveDialog v-model:open="open" :title="title">
    <template v-if="!props.inhabitant && !props.withoutTrigger" #trigger>
      <Button
        class="fixed right-4 bottom-4 z-40 h-12 rounded-full px-5 shadow-lg md:static md:h-8 md:rounded-lg md:px-2.5 md:shadow-none"
      >
        <Plus />{{ t('population.new') }}
      </Button>
    </template>
    <Form
      v-if="open"
      v-slot="{ errors, processing }"
      :route="props.inhabitant ? 'inhabitants.update' : 'inhabitants.store'"
      :params="
        props.inhabitant
          ? { id: props.vivariumId, inhabitantId: props.inhabitant.id }
          : { id: props.vivariumId }
      "
      :qs="props.qs"
      :options="{ preserveScroll: true }"
      class="flex min-h-0 flex-1 flex-col gap-4"
      @success="open = false"
    >
      <FieldGroup class="min-h-0 flex-1 overflow-y-auto px-1">
        <div v-if="!props.inhabitant" class="grid grid-cols-2 gap-2" role="radiogroup">
          <label
            v-for="mode in ['add', 'plan'] as const"
            :key="mode"
            class="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-primary/5"
            :data-mode="mode"
          >
            <input v-model="form.mode" type="radio" :value="mode" class="accent-primary" />
            {{ t(`population.modes.${mode}`) }}
          </label>
        </div>
        <input v-if="planning && !props.inhabitant" type="hidden" name="planned" value="1" />

        <Field :data-invalid="!!errors.species">
          <FieldLabel for="inhabitant-species">{{ t('population.form.species') }}</FieldLabel>
          <SuggestionInput
            id="inhabitant-species"
            v-model="form.species"
            name="species"
            :suggestions="speciesNames"
            maxlength="100"
            required
            :aria-invalid="!!errors.species"
          />
          <FieldError :errors="[errors.species]" />
        </Field>

        <Field :data-invalid="!!errors.scientificName">
          <FieldLabel for="inhabitant-scientific-name">
            {{ t('population.form.scientific_name') }}
            <span class="font-normal text-muted-foreground">{{
              t('population.form.optional')
            }}</span>
          </FieldLabel>
          <Input
            id="inhabitant-scientific-name"
            v-model="form.scientificName"
            name="scientificName"
            class="italic"
            maxlength="150"
            autocomplete="off"
            :aria-invalid="!!errors.scientificName"
          />
          <FieldError :errors="[errors.scientificName]" />
        </Field>

        <Field :data-invalid="!!errors.name">
          <FieldLabel for="inhabitant-name">
            {{ t('population.form.name') }}
            <span class="font-normal text-muted-foreground">{{
              t('population.form.optional')
            }}</span>
          </FieldLabel>
          <Input
            id="inhabitant-name"
            v-model="form.name"
            name="name"
            maxlength="50"
            autocomplete="off"
            :aria-invalid="!!errors.name"
          />
          <FieldDescription>{{ t('population.form.name_hint') }}</FieldDescription>
          <FieldError :errors="[errors.name]" />
        </Field>

        <FieldSet v-if="!props.inhabitant" :data-invalid="!!errors.kind">
          <FieldLegend variant="label">{{ t('population.form.kind') }}</FieldLegend>
          <div class="grid grid-cols-2 gap-2">
            <Button
              v-for="kind in ['fauna', 'flora'] as const"
              :key="kind"
              type="button"
              :variant="form.kind === kind ? 'default' : 'outline'"
              :aria-pressed="form.kind === kind"
              :data-kind="kind"
              @click="form.kind = kind"
              >{{ t(`population.kinds.${kind}`) }}</Button
            >
          </div>
          <input type="hidden" name="kind" :value="form.kind" />
          <FieldDescription>{{ t('population.form.kind_hint') }}</FieldDescription>
          <FieldError :errors="[errors.kind]" />
        </FieldSet>

        <Field orientation="horizontal" :data-invalid="!!errors.counted">
          <Checkbox
            id="inhabitant-counted"
            :model-value="form.counted"
            @update:model-value="(checked) => (form.counted = checked === true)"
          />
          <div class="flex flex-col gap-1">
            <FieldLabel for="inhabitant-counted">{{ t('population.form.counted') }}</FieldLabel>
            <FieldDescription>{{ t('population.form.counted_hint') }}</FieldDescription>
            <FieldError :errors="[errors.counted]" />
          </div>
          <input type="hidden" name="counted" :value="form.counted ? '1' : '0'" />
        </Field>

        <template v-if="!props.inhabitant">
          <Separator />

          <FieldSet :data-invalid="!!errors.movement">
            <FieldLegend variant="label">{{
              planning ? t('population.form.how_planned') : t('population.form.how')
            }}</FieldLegend>
            <div
              class="grid gap-2"
              :class="planning ? 'sm:grid-cols-2' : 'sm:grid-cols-3'"
              role="radiogroup"
            >
              <label
                v-for="movement in movements"
                :key="movement"
                class="flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-primary/5"
              >
                <input
                  v-model="form.movement"
                  type="radio"
                  name="movement"
                  :value="movement"
                  class="mt-0.5 accent-primary"
                />
                <span class="flex flex-col">
                  <span class="font-medium">{{
                    movement === 'census'
                      ? t('population.already_present')
                      : t(`population.movements.${movement}`)
                  }}</span>
                  <span v-if="!planning" class="text-muted-foreground">{{
                    t(`population.first_movements.${movement}`)
                  }}</span>
                </span>
              </label>
            </div>
            <FieldError :errors="[errors.movement]" />
          </FieldSet>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field :data-invalid="!!errors.quantity">
              <FieldLabel for="inhabitant-quantity">
                {{ t('population.form.quantity') }}
                <span v-if="planning" class="font-normal text-muted-foreground">{{
                  t('population.form.optional')
                }}</span>
              </FieldLabel>
              <Input
                id="inhabitant-quantity"
                v-model="form.quantity"
                name="quantity"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                :required="!planning"
                :aria-invalid="!!errors.quantity"
              />
              <FieldError :errors="[errors.quantity]" />
            </Field>
            <Field v-if="planning" :data-invalid="!!errors.dueOn">
              <FieldLabel for="inhabitant-due-on">
                {{ t('population.form.due_on') }}
                <span class="font-normal text-muted-foreground">{{
                  t('population.form.optional')
                }}</span>
              </FieldLabel>
              <Input
                id="inhabitant-due-on"
                v-model="form.dueOn"
                name="dueOn"
                type="date"
                :aria-invalid="!!errors.dueOn"
              />
              <FieldError :errors="[errors.dueOn]" />
            </Field>
            <Field v-else :data-invalid="!!errors.occurredAt">
              <FieldLabel for="inhabitant-occurred-at">{{
                t('population.form.occurred_at')
              }}</FieldLabel>
              <Input
                id="inhabitant-occurred-at"
                v-model="form.occurredAt"
                name="occurredAt"
                type="datetime-local"
                required
                :aria-invalid="!!errors.occurredAt"
              />
              <FieldError :errors="[errors.occurredAt]" />
            </Field>
          </div>

          <Field :data-invalid="!!errors.comment">
            <FieldLabel for="inhabitant-comment">
              {{ t('population.form.comment') }}
              <span class="font-normal text-muted-foreground">{{
                t('population.form.optional')
              }}</span>
            </FieldLabel>
            <Textarea
              id="inhabitant-comment"
              v-model="form.comment"
              name="comment"
              rows="3"
              maxlength="2000"
              :aria-invalid="!!errors.comment"
            />
            <FieldDescription v-if="planning">{{
              t('population.form.comment_hint')
            }}</FieldDescription>
            <FieldError :errors="[errors.comment]" />
          </Field>

          <Field v-if="planning" :data-invalid="!!errors.instructions">
            <FieldLabel for="inhabitant-instructions">
              {{ t('routine.form.instructions') }}
              <span class="font-normal text-muted-foreground">{{
                t('population.form.optional')
              }}</span>
            </FieldLabel>
            <Textarea
              id="inhabitant-instructions"
              v-model="form.instructions"
              name="instructions"
              rows="3"
              maxlength="2000"
              :aria-invalid="!!errors.instructions"
            />
            <FieldDescription>{{ t('routine.form.instructions_hint') }}</FieldDescription>
            <FieldError :errors="[errors.instructions]" />
          </Field>
        </template>
      </FieldGroup>

      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" @click="open = false">
          {{ t('population.form.cancel') }}
        </Button>
        <Button type="submit" :disabled="processing">{{ t('population.form.submit') }}</Button>
      </div>
    </Form>
  </ResponsiveDialog>
</template>
