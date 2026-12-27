type Definition = { type?: string, collection_name?: string, controls?: Record<string, Definition>[] }

/**
 * 把完全相同的控件定义提取为命名空间模板。只遍历 controls，保留每个实例的原名和父级。
 * 自带继承的节点和原始绑定、变量、动画都不改写。只在定义加引用更短时提取。
 */
export function compactControls(json: Record<string, unknown>) {
    const levels: { entry: Record<string, Definition>, name: string }[][] = []
    function collect(parent: Definition): number {
        let depth = 0
        if (!Array.isArray(parent?.controls)) return depth
        for (const entry of parent.controls) {
            if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 1) continue
            const [name] = Object.keys(entry)
            const def = entry[name]
            const h = collect(def)
            depth = Math.max(depth, h + 1)
            if (def?.type && ['panel', 'image', 'label', 'stack_panel', 'custom'].includes(def.type) &&
                /^[a-zA-Z0-9_-]+$/.test(name)) {
                (levels[h] ??= []).push({entry, name})
            }
        }
        return depth
    }
    for (const root of Object.values(json)) collect(root as Definition)
    let next = 0
    function share(body: string, count: number) {
        if (count < 2) return
        while (Object.hasOwn(json, 'cui_part_' + next)) next++
        const id = 'cui_part_' + next
        const ref = '@' + json.namespace + '.' + id
        if (body.length * (count - 1) <= id.length + 4 + count * (ref.length + 2)) return
        next++
        json[id] = JSON.parse(body)
        return ref
    }
    for (const level of levels) {
        if (!level) continue
        const groups = new Map<string, typeof level>()
        for (const node of level) {
            const key = JSON.stringify(node.entry[node.name])
            let group = groups.get(key)
            if (!group) groups.set(key, group = [])
            group.push(node)
        }
        for (const [body, nodes] of groups) {
            const ref = share(body, nodes.length)
            if (!ref) continue
            for (const { entry, name } of nodes) {
                delete entry[name]
                entry[name + ref] = {}
            }
        }
    }

    // 表单项的索引和绑定不同，但外层网格通常相同。只共享静态外框，控件树原位保留。
    const grids = new Map<string, Record<string, Definition>[]>()
    function collectGrids(parent: Definition) {
        if (!Array.isArray(parent?.controls)) return
        for (const entry of parent.controls) {
            if (!entry || typeof entry !== 'object') continue
            for (const def of Object.values(entry)) collectGrids(def)
            const def = entry.grid
            if (Object.keys(entry).length !== 1 || def?.type !== 'grid' || !Array.isArray(def.controls)) continue
            const { controls, ...frame } = def
            if (frame.collection_name !== 'form_buttons' ||
                Object.keys(frame).some(key => !['type','collection_name','grid_dimensions','size','anchor_from','anchor_to'].includes(key))) continue
            const key = JSON.stringify(frame)
            const group = grids.get(key) ?? []
            group.push(entry)
            grids.set(key, group)
        }
    }
    for (const root of Object.values(json)) collectGrids(root as Definition)
    for (const [body, entries] of grids) {
        const ref = share(body, entries.length)
        if (!ref) continue
        for (const entry of entries) {
            entry['grid' + ref] = { controls: entry.grid.controls }
            delete entry.grid
        }
    }
}
