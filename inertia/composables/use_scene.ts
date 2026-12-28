import { computed } from 'vue'
import type { Data } from '@generated/data'
import reef from '~/assets/scenes/reef.svg'
import aquarium from '~/assets/scenes/aquarium.svg'
import terrarium from '~/assets/scenes/terrarium.svg'
import paludarium from '~/assets/scenes/paludarium.svg'

/**
 * The URL of the drawing of the kind of a vivarium, that its tank shows
 * without a photo (docs/ui.md).
 */
export function useScene(vivarium: () => Pick<Data.Vivarium, 'kind' | 'waterType'>) {
  return computed(() => {
    const { kind, waterType } = vivarium()
    return { aquarium: waterType === 'salt' ? reef : aquarium, terrarium, paludarium }[kind]
  })
}
