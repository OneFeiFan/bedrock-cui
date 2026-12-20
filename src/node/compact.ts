type Definition = { type?: string, controls?: Record<string, Definition>[] }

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
            if (nodes.length < 2) continue
            while (Object.hasOwn(json, 'cui_part_' + next)) next++
            const id = 'cui_part_' + next
            const ref = '@' + json.namespace + '.' + id
            if (body.length * (nodes.length - 1) <= id.length + 4 + nodes.length * (ref.length + 2)) continue
            next++
            json[id] = nodes[0].entry[nodes[0].name]
            for (const { entry, name } of nodes) {
                delete entry[name]
                entry[name + ref] = {}
            }
        }
    }
}
