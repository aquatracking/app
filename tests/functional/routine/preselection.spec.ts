import { test } from '@japa/runner'
import { preselectCompletion } from '#helpers/completion'

const task = (
  id: string,
  fields: { task?: string; productName?: string; ended?: boolean } = {}
) => ({
  id,
  task: fields.task ?? null,
  productName: fields.productName ?? null,
  ended: fields.ended ?? false,
})
const planned = (id: string, fields: { task?: string; productName?: string; due: boolean }) => ({
  id,
  task: fields.task ?? null,
  productName: fields.productName ?? null,
  due: fields.due,
})
const entered = { task: '', productName: '' }

/**
 * The preselection of the "Completes" field (docs/features/15-routine.md,
 * "Présélection"), shared by the form of a log entry.
 */
test.group('Routine preselection of the completes field', () => {
  test('RTN-56 an ended task is never preselected', ({ assert }) => {
    assert.isNull(
      preselectCompletion({
        category: 'water_change',
        tasks: [task('a', { ended: true })],
        planned: [],
        ...entered,
      })
    )
    assert.deepEqual(
      preselectCompletion({
        category: 'water_change',
        tasks: [task('a', { ended: true }), task('b')],
        planned: [],
        ...entered,
      }),
      { kind: 'recurring', id: 'b' }
    )
  })

  test('RTN-56 a maintenance preselects the only task in progress without a task', ({ assert }) => {
    assert.deepEqual(
      preselectCompletion({
        category: 'maintenance',
        tasks: [task('a')],
        planned: [],
        task: 'Rinçage',
        productName: '',
      }),
      { kind: 'recurring', id: 'a' }
    )
    assert.isNull(
      preselectCompletion({
        category: 'maintenance',
        tasks: [task('a'), task('b')],
        planned: [],
        ...entered,
      })
    )
  })

  test('RTN-56 the task or product entered designates the candidate, case ignored', ({
    assert,
  }) => {
    const tasks = [task('a', { task: 'Rinçage du préfiltre' }), task('b', { task: 'Vitres' })]
    assert.deepEqual(
      preselectCompletion({
        category: 'maintenance',
        tasks,
        planned: [],
        task: ' rinçage du PRÉFILTRE ',
        productName: '',
      }),
      { kind: 'recurring', id: 'a' }
    )
    assert.isNull(
      preselectCompletion({
        category: 'maintenance',
        tasks,
        planned: [],
        task: 'Pompe',
        productName: '',
      })
    )
    assert.deepEqual(
      preselectCompletion({
        category: 'product',
        tasks: [],
        planned: [planned('p', { productName: 'Easy-Start', due: true })],
        task: '',
        productName: 'easy-start',
      }),
      { kind: 'planned', id: 'p' }
    )
  })

  test('RTN-56 an upcoming or undated planned entry is never preselected', ({ assert }) => {
    assert.isNull(
      preselectCompletion({
        category: 'note',
        tasks: [],
        planned: [planned('p', { due: false })],
        ...entered,
      })
    )
    assert.isNull(
      preselectCompletion({
        category: 'note',
        tasks: [],
        planned: [planned('p', { due: true }), planned('q', { due: true })],
        ...entered,
      })
    )
  })
})
