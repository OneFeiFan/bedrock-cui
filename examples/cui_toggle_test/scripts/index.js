import { ItemStack, system, world } from '@minecraft/server'
import './cui.generated.js'
import { screenRuntime } from 'bedrock-cui/runtime/screens'
import book from '../ui/toggle-book.mjs'
import responsive from '../ui/responsive-demo.mjs'
import propsDemo from '../ui/props-demo.screen.mjs'
import animLab from '../ui/anim-lab.screen.mjs'
import progressLab from '../ui/progress-lab.screen.mjs'
import measureLab from '../ui/measure-lab.screen.mjs'
import compareLab from '../ui/compare-lab.screen.mjs'
import timerLab from '../ui/timer-lab.screen.mjs'
import pagesLab from '../ui/pages-lab.screen.mjs'

// 打开时只读一次背包。翻页、查看物品和关闭详情都在客户端完成。
function openBook(player) {
    const inventory = player.getComponent('minecraft:inventory')?.container
    const counts = new Map()
    for (let i = 0; i < (inventory?.size ?? 0); i++) {
        const item = inventory.getItem(i)
        if (item) counts.set(item.typeId, (counts.get(item.typeId) ?? 0) + item.amount)
    }
    const list = [...counts].map(([id, n]) => id.replace('minecraft:', '') + ' ×' + n)
    const hints = ['diamond_sword', 'diamond', 'stick'].map(name =>
        '背包数量 ' + (counts.get('minecraft:' + name) ?? 0))
    book.open(player, { hints, inventory: player.name + ' 的背包\n' + (list.join('、') || '背包是空的') })
}

responsive.on('recipe', player => player.sendMessage('§a[CUI] 钻石剑需要两颗钻石和一根木棍。'))
propsDemo.on('apple', player => player.getComponent('minecraft:inventory')?.container?.addItem(new ItemStack('minecraft:apple', 1)))
propsDemo.on('hello', (player, n) => {
    player.playSound('random.orb')
    if (n % 5 === 0) player.getComponent('minecraft:inventory')?.container?.addItem(new ItemStack('minecraft:emerald', 1))
})

// 每个例子也可以通过 /scriptevent cui:名称 打开。
const open = {
    open: openBook,
    responsive: player => responsive.open(player),
    props: player => propsDemo.open(player),
    pages: player => pagesLab.open(player),
    anim: player => animLab.open(player),
    progress: player => progressLab.open(player),
    measure: player => measureLab.open(player),
    compare: player => compareLab.open(player),
    timer: player => timerLab.open(player),
    dump: player => screenRuntime.trace().slice(-40).forEach(line => player.sendMessage(line)),
}
const items = new Map([
    ['minecraft:book', open.open], ['minecraft:paper', open.responsive],
    ['minecraft:clock', open.anim], ['minecraft:feather', open.pages],
    ['minecraft:amethyst_shard', open.timer], ['minecraft:redstone', open.compare],
    ['minecraft:spyglass', open.measure], ['minecraft:compass', open.progress],
    ['minecraft:emerald', player => propsDemo.open(player, {
        item: { text: '绿宝石（脚本传入）', icon: 'textures/items/emerald' },
    })],
])

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => items.get(itemStack.typeId)?.(source))
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
    if (!id.startsWith('cui:') || sourceEntity?.typeId !== 'minecraft:player') return
    const name = id.slice(4)
    if (Object.prototype.hasOwnProperty.call(open, name)) open[name](sourceEntity)
})
