import test from 'node:test'
import assert from 'node:assert/strict'
import { ACHIEVEMENTS } from '../data/achievements.mjs'
import { createState, decodeState, encodeState, earnedIds, earnedText, grantCriterion, recordProgress } from '../scripts/achievement-state.mjs'

test('a trigger before its parent is neither granted nor replayed later', () => {
  let state = createState()
  assert.deepEqual(grantCriterion(state, 'mineWood', 1), { ok: false, reason: 'parent-required', parent: 'openInventory' })
  state = grantCriterion(state, 'openInventory', 2).state
  assert.deepEqual(earnedIds(state), ['openInventory'])
  state = grantCriterion(state, 'mineWood', 3).state
  assert.equal(state.earned.mineWood, 3)
})

test('awards are immutable and duplicate events preserve the original timestamp', () => {
  const initial = createState()
  const state = grantCriterion(initial, 'openInventory', 25).state
  assert.deepEqual(initial, createState())
  assert.deepEqual(grantCriterion(state, 'openInventory', 30), { ok: false, reason: 'already-earned' })
  assert.equal(state.earned.openInventory, 25)
})

test('all 34 definitions can be awarded through their real parent graph and survive reload', () => {
  assert.equal(ACHIEVEMENTS.length, 34)
  let state = createState()
  const remaining = new Set(ACHIEVEMENTS.map(({ id }) => id))
  while (remaining.size) {
    let madeProgress = false
    for (const id of remaining) {
      const result = grantCriterion(state, id, 1234)
      if (result.ok) { state = result.state; remaining.delete(id); madeProgress = true }
    }
    assert.ok(madeProgress, 'parent graph must not contain a cycle or absent parent')
  }
  assert.equal(earnedIds(state).length, 34)
  assert.deepEqual(decodeState(encodeState(state)), state)
})

test('unknown ids, prototype keys and invalid timestamps cannot create awards', () => {
  const state = createState()
  for (const id of ['unknown', '__proto__', 'constructor']) {
    assert.deepEqual(grantCriterion(state, id, 1), { ok: false, reason: 'unknown-criterion' })
  }
  for (const at of [-1, NaN, Infinity]) {
    assert.deepEqual(grantCriterion(state, 'openInventory', at), { ok: false, reason: 'invalid-time' })
  }
})

test('damage and future schemas fail explicitly instead of resetting the player save', () => {
  for (const data of ['{', '[]', '{ "version": 2, "earned": {} }', '{ "version": 1, "earned": { "mineWood": 1 } }', '{ "version": 1, "earned": { "unknown": 1 } }']) {
    assert.throws(() => decodeState(data))
  }
  assert.deepEqual(decodeState(undefined), createState())
})

test('delimiter encoding cannot conflate theEnd with theEnd2', () => {
  const state = createState()
  assert.equal(earnedText(state), '|')
  state.earned.theEnd2 = 2
  assert.equal(earnedText(state).includes('|theEnd|'), false)
  assert.equal(earnedText(state).includes('|theEnd2|'), true)
})

test('partial progress persists but never awards implicitly', () => {
  let state = grantCriterion(createState(), 'openInventory', 1).state
  const updated = recordProgress(state, 'mineWood', 1, 1, 2)
  assert.ok(updated.ok)
  assert.equal(updated.state.earned.mineWood, undefined)
  assert.deepEqual(decodeState(encodeState(updated.state)).progress.mineWood, { current: 1, target: 1, at: 2 })
  state = grantCriterion(updated.state, 'mineWood', 3).state
  assert.equal(state.progress.mineWood, undefined)
})
