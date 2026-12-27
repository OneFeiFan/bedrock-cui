import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import vm from 'node:vm'

// Load the shipped archive, not the source screen or a stubbed UI runtime. Only
// the external Minecraft host is simulated; this is not a Minecraft game test.
const archive = fs.readFileSync(new URL('../dev/LegacyAchievements.mcaddon', import.meta.url))
const entries = new Map()
for (let offset = 0; archive.readUInt32LE(offset) === 0x04034b50;) {
  const flags = archive.readUInt16LE(offset + 6)
  assert.equal(flags & 8, 0, 'ZIP data descriptors are not supported by this fixture')
  const method = archive.readUInt16LE(offset + 8)
  const size = archive.readUInt32LE(offset + 18)
  const nameLength = archive.readUInt16LE(offset + 26)
  const extraLength = archive.readUInt16LE(offset + 28)
  const start = offset + 30 + nameLength + extraLength
  const name = archive.toString('utf8', offset + 30, offset + 30 + nameLength)
  const data = archive.subarray(start, start + size)
  assert.ok(method === 0 || method === 8, 'Unexpected ZIP compression method')
  entries.set(name, method === 8 ? inflateRawSync(data) : data)
  offset = start + size
}
const code = entries.get('LegacyAchievements_BP/scripts/index.js')?.toString('utf8')
assert.ok(code, 'Build the addon before running test:pack')
const pack = JSON.parse(entries.get('LegacyAchievements_BP/manifest.json').toString('utf8'))
const resource = JSON.parse(entries.get('LegacyAchievements_RP/manifest.json').toString('utf8'))
for (const manifest of [pack, resource]) assert.deepEqual(manifest.header.min_engine_version, [1, 26, 70])
const sourcePackage = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
assert.equal(pack.header.version.join('.'), sourcePackage.version, 'Rebuild the pack after changing its version')
const manifest = JSON.parse(code.split('const screens = ')[1].split(';')[0])['cui_ui:legacy_achievements']
const saveKey = 'legacy:achievements_v1'

test('shipped module dependencies match the reported client and the pinned type definitions', () => {
  // The actual client rejected 2.11.0 before creating any script context.
  // Its content log lists 2.10.0 as the highest available stable server API.
  const targetModules = { '@minecraft/server': '2.10.0', '@minecraft/server-ui': '2.0.0' }
  const dependencies = Object.fromEntries(pack.dependencies.filter(item => item.module_name).map(item => [item.module_name, item.version]))
  assert.deepEqual(dependencies, targetModules, 'An unavailable manifest dependency prevents all commands from registering')
  for (const [name, version] of Object.entries(targetModules)) {
    assert.equal(sourcePackage.devDependencies[name], version, 'Type-check against the shipped module version')
    const installed = JSON.parse(fs.readFileSync(new URL('../node_modules/' + name + '/package.json', import.meta.url), 'utf8'))
    assert.equal(installed.version, version, 'Reinstall the pinned Script API definitions before checking the pack')
  }
})

async function boot({ missing, rejected, throwingGetter, rejectInterval = false, busy = 0 } = {}) {
  const warnings = [], forms = [], messages = [], tasks = new Map(), players = []
  let nextTask = 0, tick = 0
  const subscriptions = []
  class Signal {
    callbacks = []
    constructor(name) { this.name = name }
    subscribe(callback) {
      if (this.name === rejected) throw new Error('fixture subscription rejected: ' + this.name)
      subscriptions.push(this.name)
      this.callbacks.push(callback)
      return callback
    }
    emit(event) { for (const callback of this.callbacks) callback(event) }
  }
  function signals(group, names) {
    const result = {}
    for (const name of names) {
      const full = group + '.' + name
      if (full !== missing) result[name] = new Signal(full)
      if (full === throwingGetter) Object.defineProperty(result, name, { get() { throw new Error('fixture getter rejected: ' + full) } })
    }
    return result
  }
  class Player {
    constructor(id) {
      this.id = id; this.name = id; this.typeId = 'minecraft:player'
      this.values = new Map(); this.messages = []; this.location = { x: 0, y: 0, z: 0 }
      this.dimension = { id: 'minecraft:overworld' }
      this.inputPermissions = { isPermissionCategoryEnabled: () => true, setPermissionCategory: () => {} }
      players.push(this)
    }
    getComponent() { return undefined }
    getDynamicProperty(key) { return this.values.get(key) }
    setDynamicProperty(key, value) { this.values.set(key, value) }
    sendMessage(message) { this.messages.push(message); messages.push(message) }
  }
  function schedule(callback, delay, interval = 0) {
    const id = ++nextTask
    tasks.set(id, { callback, at: tick + Math.max(1, delay ?? 1), interval })
    return id
  }
  const system = {
    get currentTick() { return tick },
    afterEvents: { scriptEventReceive: new Signal('scriptEventReceive') },
    run: callback => schedule(callback, 1),
    runTimeout: (callback, delay) => schedule(callback, delay),
    runInterval(callback, delay = 1) {
      if (rejectInterval) throw new Error('fixture interval rejected')
      return schedule(callback, delay, delay)
    },
    clearRun: id => tasks.delete(id),
  }
  const world = {
    getAllPlayers: () => players,
    beforeEvents: signals('beforeEvents', ['entityItemPickup']),
    afterEvents: signals('afterEvents', ['playerLeave', 'playerSpawn', 'entityContainerOpened', 'entityItemDrop', 'entityItemPickup', 'itemCompleteUse', 'playerDimensionChange', 'entityDie', 'playerInteractWithBlock']),
  }
  class ActionFormData {
    buttons = []
    title(value) { this.titleText = value; return this }
    body(value) { this.bodyText = value; return this }
    button(text, icon) { this.buttons.push({ text, icon }); return this }
    show(player) {
      const form = { player, title: this.titleText, body: this.bodyText, buttons: this.buttons }
      forms.push(form)
      if (busy-- > 0) return Promise.resolve({ canceled: true, cancelationReason: 'UserBusy' })
      return new Promise(resolve => { form.respond = resolve })
    }
  }
  const context = vm.createContext({ console: { warn: (...args) => warnings.push(args.join(' ')), log: () => {} } })
  const modules = new Map()
  for (const [name, values] of [
    ['@minecraft/server', { Player, world, system, InputPermissionCategory: { Camera: 'Camera' } }],
    ['@minecraft/server-ui', { ActionFormData, uiManager: { closeAllForms: () => {} } }],
  ]) {
    modules.set(name, new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value)
    }, { context, identifier: name }))
  }
  const entry = new vm.SourceTextModule(code, { context, identifier: 'LegacyAchievements_BP/scripts/index.js' })
  await entry.link(name => {
    assert.ok(modules.has(name), 'Unexpected shipped import: ' + name)
    return modules.get(name)
  })
  await entry.evaluate()
  const player = new Player('Pack smoke player')
  async function step(count = 4) {
    for (let i = 0; i < count; i++) {
      tick++
      for (const [id, task] of [...tasks]) {
        if (task.at > tick) continue
        if (task.interval) task.at = tick + task.interval
        else tasks.delete(id)
        task.callback()
      }
      for (let j = 0; j < 12; j++) await Promise.resolve()
    }
  }
  async function command(id, message = '', sourceEntity = player) {
    // Deferred work should keep scalar command data, not a native event object.
    let valid = true
    const event = {}
    for (const [key, value] of Object.entries({ id, message, sourceEntity })) {
      Object.defineProperty(event, key, { get() { assert.ok(valid, 'Read event data during dispatch'); return value } })
    }
    system.afterEvents.scriptEventReceive.emit(event)
    valid = false
    await step()
  }
  await step()
  return { player, world, forms, warnings, messages, command, step, subscriptions }
}

function assertFormalForm(host) {
  const form = host.forms.at(-1)
  assert.ok(form, 'Command must reach the real ActionFormData boundary')
  assert.match(form.title, /cui_ui:legacy_achievements/)
  assert.equal(form.buttons.length, 37, 'Only header, count, 34 statuses and close are sent by the server')
  assert.equal(form.buttons[0].text, '@p0|成就')
  assert.equal(form.buttons[1].text, '@p1|0 / 34')
  assert.equal(host.player.values.size, 0, 'Opening UI must not award or save achievements')
  return form
}

test('shipped details are native client toggles with no selection or dismissal form actions', () => {
  assert.deepEqual(manifest.buttons.map(button => button.method), ['__close'])
  assert.deepEqual(manifest.data.map(data => data.name), ['headerTitle', 'countText', 'statuses'])
  const toggles = []
  function walk(value) {
    if (!value || typeof value !== 'object') return
    for (const [key, child] of Object.entries(value)) {
      if (key.endsWith('@common.toggle')) toggles.push([key, child])
      walk(child)
    }
  }
  for (const [name, data] of entries) {
    if (name.startsWith('LegacyAchievements_RP/ui/') && name.endsWith('.json')) walk(JSON.parse(data.toString('utf8')))
  }
  const definitions = JSON.parse(fs.readFileSync(new URL('../data/legacy-graph.1.11.2.json', import.meta.url), 'utf8'))
  for (const { id } of definitions) {
    const opener = toggles.find(([name]) => name === 'achievement_details_' + id + '_l1@common.toggle')
    assert.ok(opener, 'Native detail opener must exist for ' + id)
    assert.equal(opener[1].$toggle_binding_type, 'none')
    assert.equal(opener[1].$toggle_name, 'achievement_details')
    assert.ok(toggles.some(([name]) => name.startsWith('achievement_details_none_l')), 'Native dismissal must stay client-side')
  }
})

test('shipped empty-message open command reaches real screen registry, runtime and form', async () => {
  const host = await boot()
  await host.command('legacy:open')
  assertFormalForm(host)
  assert.equal(host.subscriptions[0], 'scriptEventReceive', 'Register commands before any detector')
  assert.deepEqual(host.warnings, [])
})

test('a missing detector signal cannot disable open or later detector subscriptions', async () => {
  const host = await boot({ missing: 'afterEvents.entityContainerOpened' })
  await host.command('legacy:open')
  assertFormalForm(host)
  assert.equal(host.world.afterEvents.entityDie.callbacks.length, 1)
  assert.ok(host.warnings.some(text => text.includes('afterEvents.entityContainerOpened')))
})

test('a rejected detector subscription cannot disable commands or later detectors', async () => {
  const host = await boot({ rejected: 'beforeEvents.entityItemPickup' })
  await host.command('legacy:open')
  assertFormalForm(host)
  assert.equal(host.world.afterEvents.entityItemPickup.callbacks.length, 1)
  assert.equal(host.world.afterEvents.entityDie.callbacks.length, 1)
  assert.ok(host.warnings.some(text => text.includes('beforeEvents.entityItemPickup')))
})

test('throwing native signal getters and interval initialization stay isolated', async () => {
  const host = await boot({ throwingGetter: 'afterEvents.entityItemDrop', rejectInterval: true })
  await host.command('legacy:open')
  assertFormalForm(host)
  assert.equal(host.world.afterEvents.entityDie.callbacks.length, 1)
  await host.command('legacy:status')
  assert.match(host.messages.join('\n'), /afterEvents.entityItemDrop/)
  assert.match(host.messages.join('\n'), /minecartSample/)
})

test('missing compass or cleanup events cannot disable the command entry', async () => {
  for (const missing of ['afterEvents.playerInteractWithBlock', 'afterEvents.playerLeave']) {
    const host = await boot({ missing })
    await host.command('legacy:open')
    assertFormalForm(host)
    assert.ok(host.warnings.some(text => text.includes(missing)))
  }
})

test('status reports actual pack version, command receipt, detector failures and save health', async () => {
  const host = await boot({ missing: 'afterEvents.entityContainerOpened' })
  await host.command('legacy:status')
  const response = host.messages.join('\n')
  assert.ok(response.includes(pack.header.version.join('.')), 'Report the version in the shipped manifest')
  assert.match(response, /命令已接收/)
  assert.match(response, /afterEvents.entityContainerOpened/)
  assert.match(response, /存档.*正常/)
  assert.equal(host.forms.length, 0)
  assert.equal(host.player.values.size, 0)
  host.player.values.set(saveKey, '{broken')
  await host.command('legacy:status')
  assert.match(host.messages.at(-1), /存档.*失败/)
  assert.equal(host.player.values.get(saveKey), '{broken')
})

test('real runtime retries UserBusy after a chat command before opening the form', async () => {
  const host = await boot({ busy: 3 })
  await host.command('legacy:open')
  await host.step(6)
  assert.equal(host.forms.length, 4)
  assertFormalForm(host)
  assert.equal(host.messages.length, 0, 'Opening must not send a chat message that interferes with the form')
  assert.deepEqual(host.warnings, [])
})

test('shipped preview bypasses a corrupt save without modifying it', async () => {
  const host = await boot()
  host.player.values.set(saveKey, '{broken')
  await host.command('legacy:open')
  assert.equal(host.forms.length, 0)
  assert.ok(host.messages.some(message => message.includes('界面打开失败')))
  await host.command('legacy:preview')
  const form = host.forms.at(-1)
  assert.equal(form.buttons[0].text, '@p0|成就 · 演示')
  assert.equal(form.buttons[1].text, '@p1|8 / 34')
  const close = manifest.buttons.find(button => button.method === '__close')
  assert.ok(close)
  form.respond({ canceled: false, selection: close.index })
  await host.step()
  assert.equal(host.forms.length, 1)
  assert.equal(host.player.values.get(saveKey), '{broken')
})

test('real close action removes the instance so later awards cannot reopen it', async () => {
  const host = await boot()
  await host.command('legacy:open')
  const form = assertFormalForm(host)
  const close = manifest.buttons.find(button => button.method === '__close')
  form.respond({ canceled: false, selection: close.index })
  await host.step()
  await host.command('legacy:criterion', 'openInventory')
  assert.ok(JSON.parse(host.player.values.get(saveKey)).earned.openInventory >= 0)
  assert.equal(host.forms.length, 1)
})
