// Isolate optional host features: a detector failure must not disable commands
// or unrelated detectors. This never substitutes an approximate criterion.
const features = new Map()

/** @param {string} name @param {() => void} initialize */
export function initializeFeature(name, initialize) {
  try {
    initialize()
    features.set(name, { name, ok: true, error: '' })
    return true
  } catch (error) {
    features.set(name, { name, ok: false, error: String(error) })
    const stack = error instanceof Error && error.stack ? '\n' + error.stack : ''
    console.warn('[legacy-achievements] disabled ' + name + ': ' + String(error) + stack)
    return false
  }
}

/**
 * Resolve the signal inside the guard: even a native getter can throw.
 * @template T
 * @param {string} name
 * @param {() => { subscribe(callback: (event: T) => void): unknown }} signalFor
 * @param {(event: T) => void} callback
 */
export function subscribeFeature(name, signalFor, callback) {
  return initializeFeature(name, () => {
    const signal = signalFor()
    if (!signal || typeof signal.subscribe !== 'function') throw new Error('当前客户端未提供该事件')
    signal.subscribe(callback)
  })
}

export function getStartupStatus() { return [...features.values()].map(feature => ({ ...feature })) }
