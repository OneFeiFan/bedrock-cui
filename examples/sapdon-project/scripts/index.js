import { system, world } from '@minecraft/server'
import './cui.generated.js'
import book from '../ui/book.screen.mjs'

function openGuide(player) {
    book.open(player, { reader: `你好，${player.name}` })
}

world.afterEvents.itemUse.subscribe(({ itemStack, source }) => {
    if (itemStack.typeId === 'minecraft:book') openGuide(source)
})
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
    if (id === 'cui:book' && sourceEntity?.typeId === 'minecraft:player') openGuide(sourceEntity)
})
