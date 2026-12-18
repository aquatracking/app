import { test } from '@japa/runner'
import { preselectCompletion } from '#helpers/completion'

/**
 * A planned entry of the "inhabitants" category, as an option of the
 * "Completes" field, in the order of the field.
 */
const planned = (id: string, inhabitantId: string, movement: string, due = false) => ({
  id,
  task: null,
  productName: null,
  inhabitantId,
  movement,
  due,
})
const entered = (inhabitantId: string, movement: string, inhabitantPlanned: boolean) => ({
  category: 'inhabitants',
  tasks: [],
  task: '',
  productName: '',
  inhabitantId,
  movement,
  inhabitantPlanned,
})

/**
 * The preselection of the "Completes" field for a planned inhabitant
 * (docs/features/18-planned-inhabitants.md, "Journal").
 */
test.group('Planned inhabitants: preselection', () => {
  test('PLI-18 an arrival entered on a planned inhabitant preselects its planned arrival without date or upcoming, the first of two in the order of the field', ({
    assert,
  }) => {
    assert.deepEqual(
      preselectCompletion({
        ...entered('neon', 'arrival', true),
        planned: [planned('later', 'neon', 'arrival')],
      }),
      { kind: 'planned', id: 'later' }
    )
    assert.deepEqual(
      preselectCompletion({
        ...entered('neon', 'arrival', true),
        planned: [
          planned('saturday', 'neon', 'arrival'),
          planned('next-month', 'neon', 'arrival'),
          planned('other', 'guppy', 'arrival'),
        ],
      }),
      { kind: 'planned', id: 'saturday' }
    )
  })

  test('PLI-18 a birth entered on a planned inhabitant does not preselect its planned arrival', ({
    assert,
  }) => {
    assert.isNull(
      preselectCompletion({
        ...entered('neon', 'birth', true),
        planned: [planned('arrival', 'neon', 'arrival')],
      })
    )
    assert.deepEqual(
      preselectCompletion({
        ...entered('neon', 'birth', true),
        planned: [planned('arrival', 'neon', 'arrival'), planned('birth', 'neon', 'birth')],
      }),
      { kind: 'planned', id: 'birth' }
    )
  })

  test('PLI-18 for a current inhabitant, an upcoming planned arrival is still not preselected', ({
    assert,
  }) => {
    assert.isNull(
      preselectCompletion({
        ...entered('neon', 'arrival', false),
        planned: [planned('later', 'neon', 'arrival')],
      })
    )
    assert.deepEqual(
      preselectCompletion({
        ...entered('neon', 'arrival', false),
        planned: [planned('due', 'neon', 'arrival', true)],
      }),
      { kind: 'planned', id: 'due' }
    )
  })
})
