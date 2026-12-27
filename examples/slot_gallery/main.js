import { ItemStack, system, world } from '@minecraft/server'
import { registerScreens } from 'bedrock-cui/runtime/screens'
import { contents, form } from './cui.config.mjs'

registerScreens(__GALLERY_MANIFESTS__)
function show(player) {
    form.open(player)
}

// 仅在专用演示世界首次进入时搭建，之后不回填木桶，也不改动玩家背包。
const key = 'cui:slot_gallery'
function setup(player) {
    const dim = player.dimension
    const x = Math.floor(player.location.x), z = Math.floor(player.location.z)
    const y = Math.max(108, Math.floor(player.location.y) + 10)
    const block = (dx, dy, dz) => dim.getBlock({ x:x + dx, y:y + dy, z:z + dz })
    for (let dx = -4; dx <= 4; dx++) for (let dz = -5; dz <= 2; dz++) {
        for (let dy = -1; dy <= 3; dy++) if (!block(dx, dy, dz)?.isAir) return
    }
    for (let dx = -4; dx <= 4; dx++) for (let dz = -5; dz <= 2; dz++) {
        const edge = Math.abs(dx) === 4 || dz === -5 || dz === 2
        block(dx, -1, dz).setType(edge ? 'minecraft:stone_bricks' : 'minecraft:oak_planks')
        if (edge) block(dx, 0, dz).setType('minecraft:oak_fence')
    }
    for (const dx of [-1, 1]) {
        block(dx, 0, -3).setType('minecraft:oak_planks')
        block(dx, 1, -3).setType('minecraft:standing_sign')
        block(dx, 1, -3).getComponent('minecraft:sign')?.setText(dx < 0 ? '点选表单\n右键工作台' : '原生容器\n右键木桶')
    }
    const bench = block(-1, 0, -2)
    bench.setType('minecraft:crafting_table')
    const barrel = block(1, 0, -2)
    barrel.setType('minecraft:barrel')
    const inventory = barrel.getComponent('minecraft:inventory').container
    for (const [slot, type, amount] of contents) inventory.setItem(slot, new ItemStack('minecraft:' + type, amount))
    world.setDynamicProperty(key, bench.location)
    player.teleport({x:x + 0.5, y, z:z + 1.0}, {facingLocation:{x:x + 0.5, y:y + 0.65, z:z - 1.5}})
    player.sendMessage('左侧工作台只选格子，右侧木桶可拖动物品。')
}

world.afterEvents.playerSpawn.subscribe(({ initialSpawn, player }) => {
    if (!initialSpawn || world.getDynamicProperty(key)) return
    system.runTimeout(() => {
        if (player.isValid && !world.getDynamicProperty(key)) setup(player)
    }, 80)
})
world.beforeEvents.playerInteractWithBlock.subscribe(event => {
    const { block, player } = event
    if (block.typeId !== 'minecraft:crafting_table' || block.dimension.id !== 'minecraft:overworld') return
    const pos = world.getDynamicProperty(key)
    if (!pos || block.x !== pos.x || block.y !== pos.y || block.z !== pos.z) return
    event.cancel = true
    if (event.isFirstEvent) system.run(() => { if (player.isValid && !form.isOpen(player)) show(player) })
})
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
    if (id === 'cui:slots' && sourceEntity?.typeId === 'minecraft:player') show(sourceEntity)
})
