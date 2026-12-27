import { compileContainer, SlotGrid } from 'bedrock-cui'
import { sortingPage } from './cui.config.mjs'

// 只在对照世界替换桌面木桶的 chest.barrel_panel。升级游戏时需核对原版控件名。
export function barrelFiles() {
    const page = sortingPage(true)
    const grid = page.children.find(c => c instanceof SlotGrid)
    if (page.slotCount !== 27 || grid?.first !== 0 || grid.columns !== 9 || grid.rows !== 3)
        throw Error('木桶需要按行连续的 9 × 3 个槽位')
    const { files, issues } = compileContainer(page, 'bedrock', 'block')
    if (issues.length) throw Error(JSON.stringify(issues))
    const ns = 'cui_container_' + page.id
    const { body, desktop } = files['ui/' + ns + '.json']
    // 让原版网格分配集合索引，避免为每个槽位创建独立的容器控件。
    const storage = body.controls.find(c => c.storage)
    const { offset, size } = storage.storage
    delete storage.storage
    storage['storage@chest.small_chest_grid'] = { offset, size }
    // barrel_panel 本身必须有 type。原版的同名控件只是一条继承声明，没有可追加的 controls。
    return {
        'ui/cui_sorting_body.json': { namespace:ns, body },
        'ui/cui_sorting_barrel.json': { namespace:'chest', barrel_panel:desktop },
    }
}
