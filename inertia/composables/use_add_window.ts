import { inject, type InjectionKey, provide, reactive, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { sectionOf } from '#helpers/navigation'
import { useOpenVivarium } from '~/composables/use_open_vivarium'

export const ADD_CHOICES = ['reading', 'entry', 'plan'] as const
export type AddChoice = (typeof ADD_CHOICES)[number]

interface Opening {
  choice: AddChoice
  /**
   * The category of the entry or of the plan, "" to choose it.
   */
  category?: string
}

interface AddWindow {
  state: { open: boolean; choice: AddChoice; category: string }
  /**
   * Opens the window, on the choice of the page unless one is given.
   */
  openAdd: (opening?: Opening) => void
}

const addKey: InjectionKey<AddWindow> = Symbol('add window')

/**
 * The single "Add" window of the pages of a vivarium
 * (docs/features/19-interface-redesign.md, "Fenêtre « Ajouter »"), that the
 * layout holds and that its bars and the pages open ("useAddWindow").
 */
export function provideAddWindow() {
  const page = usePage()
  const vivarium = useOpenVivarium()
  const state = reactive<AddWindow['state']>({ open: false, choice: 'reading', category: '' })

  /**
   * To plan from "To do", an entry from a list of the log, of the
   * category it is filtered on, a reading elsewhere.
   */
  function preselection(): Opening {
    const section = sectionOf(page.component)
    if (section === 'todo') return { choice: 'plan' }
    if (section === 'activity') {
      const { tab, filters, categories } = page.props as unknown as {
        tab: string
        filters: { category: string | null }
        categories: Data.LogCategory[] | null
      }
      const category = categories?.find(({ code }) => code === filters.category)?.code
      if (category || tab === 'log') return { choice: 'entry', category }
    }
    return { choice: 'reading' }
  }

  function openAdd(opening?: Opening) {
    if (!vivarium.value || vivarium.value.isArchived) return
    const { choice, category = '' } = opening ?? preselection()
    Object.assign(state, { open: true, choice, category })
  }

  /**
   * Closed by leaving for another page, not by a filter or a refused form.
   */
  watch([() => page.component, () => vivarium.value?.id], () => {
    state.open = false
  })

  const window = { state, openAdd }
  provide(addKey, window)
  return window
}

export function useAddWindow() {
  return inject(addKey)!
}
