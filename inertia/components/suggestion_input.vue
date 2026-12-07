<script setup lang="ts">
/**
 * Free text field that suggests values already entered: what is typed
 * narrows the list, choosing a suggestion fills the field, and any
 * other text stays valid. The list is drawn by the application, not by
 * the browser: the one of a `datalist` is misplaced on mobile, over the
 * fields and the keyboard. The attributes (id, name, required…) go to
 * the input.
 */
import { computed, ref, watch } from 'vue'
import { AutocompleteInput, AutocompleteRoot, useFilter } from 'reka-ui'
import {
  ComboboxAnchor,
  ComboboxItem,
  ComboboxList,
  ComboboxViewport,
} from '~/components/ui/combobox'
import { InputGroup } from '~/components/ui/input-group'

defineOptions({ inheritAttrs: false })

const props = defineProps<{ suggestions: readonly string[] }>()
const model = defineModel<string>({ required: true })

/**
 * The list is open only while a suggestion matches what is typed, with
 * the filter of the list itself: an empty list would still take the
 * first Escape meant for the window that holds the form.
 */
const { contains } = useFilter({ sensitivity: 'base' })
const hasMatch = computed(() =>
  props.suggestions.some((suggestion) => !model.value || contains(suggestion, model.value))
)
const wanted = ref(false)

/**
 * The list highlights its first suggestion by itself. Enter chooses the
 * highlighted one only once the user moved in the list with the arrows:
 * otherwise it closes the list and submits what is typed, so that a
 * text contained in a suggestion can be entered as it is. Typing or
 * closing the list starts over.
 */
const navigated = ref(false)
watch(model, () => (navigated.value = false))

function onOpenChange(open: boolean) {
  wanted.value = open
  if (!open) navigated.value = false
}

function submitTyped(event: KeyboardEvent) {
  if (navigated.value) return
  event.stopImmediatePropagation()
  onOpenChange(false)
}
</script>

<template>
  <AutocompleteRoot
    v-model="model"
    :open="wanted && hasMatch"
    open-on-focus
    open-on-click
    @update:open="onOpenChange"
  >
    <ComboboxAnchor as-child>
      <InputGroup>
        <AutocompleteInput
          v-bind="$attrs"
          data-slot="input-group-control"
          class="h-full w-full min-w-0 flex-1 bg-transparent px-2.5 text-base outline-none md:text-sm"
          @keydown.up="navigated = true"
          @keydown.down="navigated = true"
          @keydown.enter.capture="submitTyped"
        />
      </InputGroup>
    </ComboboxAnchor>
    <ComboboxList>
      <ComboboxViewport
        class="max-h-[min(--spacing(56),var(--reka-combobox-content-available-height))] w-full"
      >
        <ComboboxItem
          v-for="suggestion in props.suggestions"
          :key="suggestion"
          :value="suggestion"
          class="py-2 pr-1.5"
        >
          {{ suggestion }}
        </ComboboxItem>
      </ComboboxViewport>
    </ComboboxList>
  </AutocompleteRoot>
</template>
