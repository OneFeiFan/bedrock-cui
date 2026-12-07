import { ACHIEVEMENTS } from '../data/achievements.mjs'

export const SCHEMA_VERSION = 1
const definitions = new Map(ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]))
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key)
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const validTime = (value) => Number.isFinite(value) && value >= 0

export function createState() {
  return { version: SCHEMA_VERSION, earned: {}, progress: {} }
}

/** Strict decoding prevents a damaged/future save from being silently overwritten. */
export function decodeState(serialized) {
  if (serialized === undefined || serialized === null || serialized === '') return createState()
  if (typeof serialized !== 'string') throw new Error('成就存档必须为 JSON 字符串')
  const value = JSON.parse(serialized)
  if (!isObject(value) || value.version !== SCHEMA_VERSION || !isObject(value.earned)) {
    throw new Error('成就存档版本或结构不受支持')
  }
  const state = createState()
  for (const [id, at] of Object.entries(value.earned)) {
    if (!definitions.has(id) || !validTime(at)) throw new Error(`无效的成就记录：${id}`)
    state.earned[id] = at
  }
  for (const id of Object.keys(state.earned)) {
    const parent = definitions.get(id).parent
    if (parent && !owns(state.earned, parent)) throw new Error(`成就 ${id} 缺少前置 ${parent}`)
  }
  if (value.progress !== undefined && !isObject(value.progress)) throw new Error('无效的进度记录')
  for (const [id, progress] of Object.entries(value.progress ?? {})) {
    if (!definitions.has(id) || !isObject(progress) || !Number.isFinite(progress.current) ||
        !Number.isFinite(progress.target) || progress.current < 0 || progress.target <= 0 ||
        progress.current > progress.target || !validTime(progress.at)) {
      throw new Error(`无效的进度记录：${id}`)
    }
    state.progress[id] = { current: progress.current, target: progress.target, at: progress.at }
  }
  return state
}

export function encodeState(state) {
  const normalized = decodeState(JSON.stringify(state))
  const encoded = JSON.stringify(normalized)
  if (encoded.length > 30000) throw new Error('成就存档超过动态属性安全长度')
  return encoded
}

export function earnedIds(state) {
  return ACHIEVEMENTS.filter(({ id }) => owns(state.earned, id)).map(({ id }) => id)
}

/** Separators keep e.g. theEnd from accidentally matching theEnd2. */
export function earnedText(state) {
  const ids = earnedIds(state)
  return ids.length ? `|${ids.join('|')}|` : '|'
}

export function canGrant(state, id) {
  const definition = definitions.get(id)
  if (!definition) return { ok: false, reason: 'unknown-criterion' }
  if (owns(state.earned, id)) return { ok: false, reason: 'already-earned' }
  if (definition.parent && !owns(state.earned, definition.parent)) {
    return { ok: false, reason: 'parent-required', parent: definition.parent }
  }
  return { ok: true }
}

/** A missed trigger is never queued for later: the parent must exist at this moment. */
export function grantCriterion(state, id, at = Date.now()) {
  const result = canGrant(state, id)
  if (!result.ok) return result
  if (!validTime(at)) return { ok: false, reason: 'invalid-time' }
  const progress = { ...state.progress }
  delete progress[id]
  return {
    ok: true,
    state: { version: SCHEMA_VERSION, earned: { ...state.earned, [id]: at }, progress },
  }
}

/** Optional authoritative integrations can persist partial progress without awarding. */
export function recordProgress(state, id, current, target, at = Date.now()) {
  const result = canGrant(state, id)
  if (!result.ok) return result
  if (!Number.isFinite(current) || !Number.isFinite(target) || current < 0 ||
      target <= 0 || current > target || !validTime(at)) {
    return { ok: false, reason: 'invalid-progress' }
  }
  return {
    ok: true,
    state: { ...state, progress: { ...state.progress, [id]: { current, target, at } } },
  }
}
