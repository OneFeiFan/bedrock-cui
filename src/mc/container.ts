import { Button, Panel, Raw, Stack, type Element } from '../core/element.js'
import { Anchor, Length } from '../core/values.js'
import { compileNamespace, type CompileResult } from './compile.js'

export type ContainerTarget = 'bedrock' | 'netease'
type Json = Record<string, unknown>
const cell = 18

/** 原生容器上半部。引擎负责玩家背包、快捷栏、光标和物品移动。 */
export class ContainerPage extends Panel {
    constructor(readonly id: string, readonly title: string, readonly slotCount: number) {
        super()
        this.setSize(162, Math.ceil(slotCount / 9) * cell)
    }
}

/** 从 first 开始按行连续排列，偏移相对于上半部左上角。 */
export class SlotGrid extends Panel {
    constructor(readonly first: number, readonly columns: number, readonly rows: number) {
        super()
        if (![first, columns, rows].every(Number.isSafeInteger) || first < 0 ||
            columns < 1 || rows < 1 || columns * rows > 108) throw new Error('原生槽位索引或行列数无效')
        this.setAnchor(Anchor.TOP_LEFT).setSize(columns * cell, rows * cell)
    }
}

export class Slot extends SlotGrid {
    constructor(index: number) { super(index, 1, 1) }
}

export interface CompiledContainer {
    /** 仅合并对应字段，保留方块的其他描述、组件与方块实体属性。 */
    block: {
        description: {base_block?: string}
        components: Json
    }
    /** 键为相对资源包的路径，按顺序追加至 ui/_ui_defs.json。 */
    files: Record<string, Json>
    issues: CompileResult['issues']
}

function checkPlacement(el: Element) {
    if ((el.visible !== undefined && el.visible !== true) || el.enabled === false ||
        el.alpha === 0 || el.props.raw || el.props.padding) {
        throw new Error('不能隐藏或改写原生槽位，快捷转移仍能向隐藏格放入物品')
    }
}

function buildBody(page: ContainerPage, collection: string, height: number) {
    checkPlacement(page)
    const body = page.clone().setAnchor(Anchor.TOP_LEFT).setOffset(7, 20)
    const used = new Set<number>()
    const cells: [number, number][] = []
    function check(el: Element) {
        if (el instanceof Button) throw new Error('原生容器不能派发表单按钮事件')
        if (el instanceof SlotGrid && el.parent !== body) throw new Error('Slot 和 SlotGrid 请直接放在 ContainerPage 中')
        el.children.forEach(check)
    }
    check(body)
    for (const grid of body.children) {
        if (!(grid instanceof SlotGrid)) continue
        checkPlacement(grid)
        const {first, columns, rows} = grid
        const [x, y] = grid.offset?.toJSON() ?? [0, 0]
        const [width, h] = grid.size?.toJSON() ?? []
        if (grid.children.length || width !== cell * columns || h !== cell * rows ||
            grid.anchorFrom?.toJSON() !== 'top_left' || grid.anchorTo?.toJSON() !== 'top_left' ||
            typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x + y) ||
            x < 0 || y < 0 || x + width > 162 || y + h > height) {
            throw new Error('槽位组须保持原生尺寸，使用左上角坐标且不能超出页面')
        }
        for (let i = 0; i < columns * rows; i++) {
            const index = first + i
            if (index >= page.slotCount || used.has(index)) throw new Error('槽号越界或重复 ' + index)
            used.add(index)
            const dx = (i % columns) * cell, dy = Math.floor(i / columns) * cell
            if (cells.some(([a,b]) => Math.abs(x + dx - a) < cell && Math.abs(y + dy - b) < cell))
                throw new Error('槽位重叠 ' + index)
            cells.push([x + dx, y + dy])
            // 每格拥有独立的集合上下文，分开摆放也不会重排槽号。
            grid.add(new Stack('horizontal').setName('slot_' + index).setAnchor(Anchor.TOP_LEFT)
                .setOffset(dx, dy).setSize(cell, cell).setRaw('collection_name', collection)
                .add(new Raw({collection_index: index, $item_collection_name: collection}, 'common.container_item')
                    .setName('item').setSize(cell, cell)))
        }
    }
    if (used.size !== page.slotCount) throw new Error('存在未显示的槽位，快捷转移可能把物品放入隐藏格')
    return body
}

const use = (template: string, props: Json = {}) => ({[template]: props})

function desktop(ns: string, title: string, height: number) {
    const controls = [
        use('heading@common.section_heading_label', {
            anchor_from: 'top_left', anchor_to: 'top_left', offset: [7, 6],
            size: [144, 12], text: title, localize: false,
        }),
        use('body@' + ns + '.body'),
        use('inventory@common.inventory_panel_bottom_half_with_label'),
        use('hotbar@common.hotbar_grid_template'),
        use('hold@common.inventory_take_progress_icon_button'),
        use('flying@common.flying_item_renderer', {layer: 15}),
    ]
    return {type: 'panel', controls: [
        use('helpers@common.container_gamepad_helpers'),
        use('selected_item_details_factory@common.selected_item_details_factory'),
        use('item_lock_notification_factory@common.item_lock_notification_factory'),
        use('root@common.root_panel', {size: [176, height + 116], layer: 1, controls: [
            use('frame@common.common_panel', {$close_button_layer: 8}),
            {content: {type: 'panel', layer: 5, controls}},
            use('selected@common.inventory_selected_icon_button'),
            use('cursor@common.gamepad_cursor_button'),
        ]}),
    ]}
}

const percent = (part: number, total: number) => +(100 * part / total).toFixed(5)

// 从已校验的同一棵树派生触控布局，槽号、分组和装饰一起缩放。
function pocketBody(body: ContainerPage, height: number) {
    function resize(parent: Element, w: number, h: number) {
        const relative = (v: number | string, length: number) =>
            typeof v === 'number' && length > 0 ? Length.pct(percent(v, length)) : Length.from(v)
        for (const el of parent.children) {
            const [width, childHeight] = el.size?.toJSON() ?? [w, h]
            const [x, y] = el.offset?.toJSON() ?? [0, 0]
            if (el.offset) el.setOffset(relative(x, w), relative(y, h))
            if (el.size) el.setSize(relative(width, w), relative(childHeight, h))
            if (el instanceof Raw && el.template === 'common.container_item') {
                el.setTemplate('common.pocket_ui_container_item').setJson({...el.json,
                    $cell_image_size: ['100%', '100%'], $item_renderer_panel_size: ['100%', '100%'],
                    $item_renderer_size: ['86%', '86%'],
                })
            }
            resize(el, typeof width === 'number' ? width : 0, typeof childHeight === 'number' ? childHeight : 0)
        }
    }
    const result = body.clone().setAnchor(Anchor.TOP_CENTER).setOffset(0, 0)
        .setSize(Length.pct(), Length.ofOwnWidth(percent(height, 162)))
    resize(result, 162, height)
    return result
}

function pocket(ns: string, title: string, height: number) {
    // 左栏保留原生背包。右栏按九格宽度等比居中，超出视口时可滚动。
    return {type: 'panel', controls: [
        use('helpers@common.container_gamepad_helpers', {layer: 3}),
        use('background@pocket_containers.background_panel', {layer: 0}),
        use('header@pocket_containers.header_area', {layer: 2, $container_title: title, $localize_title: true}),
        use('bag@pocket_containers.half_screen', {$container_size: 36, $pane_collection: 'combined_hotbar_and_inventory_items'}),
        {machine: {
            type: 'panel', size: ['50%', '100% - 27px'], offset: [0, 27],
            anchor_from: 'top_middle', anchor_to: 'top_left', layer: 1,
            controls: [use('layout@common.scrolling_panel', {
                size: ['94%', percent(height, 162) + '%x + 2px'], max_size: [9 * 28, '95%'],
                $scrolling_content: ns + '.pocket_body', $show_background: false,
                $allow_scrolling_even_when_content_fits: false,
            })],
        }},
        use('selected_item_details_factory@common.selected_item_details_factory'),
        use('item_lock_notification_factory@common.item_lock_notification_factory'),
        use('cursor@common.gamepad_cursor_button'),
        use('selected@common.inventory_selected_icon_button'),
        use('hold@common.inventory_take_progress_icon_button'),
        use('flying@common.flying_item_renderer', {layer: 12}),
    ]}
}

/** 将同一份布局编译为网易自定义容器或国际版数据驱动方块容器。 */
export function compileContainer(page: ContainerPage, target: ContainerTarget): CompiledContainer {
    if (target !== 'netease' && target !== 'bedrock') throw new Error('未知的容器平台')
    const {id, title, slotCount} = page
    if (!/^[a-z][a-z0-9_]*$/.test(id)) throw new Error('容器 id 请用小写英文、数字和下划线，以字母开头')
    if (!title.trim() || /^[#$]/.test(title)) throw new Error('请提供可见的容器标题')
    const netease = target === 'netease'
    const max = netease ? 108 : 54
    if (!Number.isInteger(slotCount) || slotCount < 1 || slotCount > max)
        throw new Error(target + ' 原生容器容量应为 1–' + max)
    const ns = 'cui_container_' + id
    const [width, height] = page.size?.toJSON() ?? []
    if (width !== 162 || typeof height !== 'number' || !Number.isFinite(height) || height < cell)
        throw new Error('上半部宽度固定为 162，高度至少为 18')
    const collection = netease ? 'netease_container' : 'container_items'
    const body = buildBody(page, collection, height)
    const {json, issues} = compileNamespace(ns, {body, pocket_body: pocketBody(body, height)})
    if (height + 116 > 240) issues.push({
        rule: 'container-height', level: 'warning', path: ns,
        message: '桌面容器总高度为 ' + (height + 116) + '，请在目标 GUI 缩放下核对上下边缘',
    })
    json.desktop = desktop(ns, title, height)
    json.pocket = pocket(ns, title, height)
    const files: Record<string, Json> = {['ui/' + ns + '.json']: json}
    const profiles = [
        {requires: '$desktop_screen', $screen_content: ns + '.desktop',
            $screen_bg_content: 'common.screen_background', $screen_background_alpha: 0.4},
        {requires: '$pocket_screen', $screen_content: ns + '.pocket'},
    ]
    if (netease) {
        json['screen@common.inventory_screen_common'] = {close_on_player_hurt: true, variables: profiles}
        return {files, issues, block: {
            description: {base_block: 'netease_container'},
            components: {'netease:block_container': {
                container_size: slotCount, screen_name: ns + '.screen', custom_description: title,
            }},
        }}
    }

    // 标题是稳定的路由键。不同机器即使容量相同也不能共用布局。
    const key = 'cui.container.' + id
    if (key.length > 256) throw new Error('国际版容器标题键过长')
    const routes = profiles.map(profile => ({...profile,
        requires: `(${profile.requires} and ($container_title = '${key}') and ($container_size = ${slotCount}))`,
    }))
    // 不替换原生画布。将同一条件放在默认规则两侧，首条或末条优先时都保留命中结果。
    files['ui/cui_route_' + id + '.json'] = {
        namespace: 'data_driven_container',
        screen: {modifications: ['insert_front', 'insert_back'].map(operation =>
            ({array_name: 'variables', operation, value: routes}))},
    }
    return {files, issues, block: {
        description: {},
        components: {'minecraft:block_entity': {
            container: {slot_count: slotCount, title: key, show_ui_on_interaction: true},
        }},
    }}
}
