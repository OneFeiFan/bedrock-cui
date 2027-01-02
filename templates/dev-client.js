// bedrock-cui dev 的预览页面：读取项目配置，按界面逐个预览；右侧编辑表单数据；服务端翻页可直接点击。
import config from 'virtual:cui-config'
import TEXTURES from 'virtual:cui-textures'
import { ContainerPage, Screen, Item, Timer, setMetricsProfile, signal } from 'bedrock-cui'
import { Pages, ServerPagesPreview, _propDefault, screenOf, previewContainer } from 'bedrock-cui/internal'
import { mountPreview, runScreenInBrowser } from 'bedrock-cui/web'

// 界面：defineUI 定义的界面（数组），或「界面 id → 函数」
const entries = Array.isArray(config.screens)
    ? Object.fromEntries(config.screens.map((s) => [s.id, s]))
    : { ...config.screens }
const layouts = new Set()
for (const entry of config.containers ?? []) {
    const page = entry instanceof ContainerPage ? entry : entry.page
    if (layouts.has(page)) continue
    layouts.add(page)
    const name = '容器 · ' + page.id
    entries[Object.hasOwn(entries, name) ? name + ' · ' + entry.target + '/' + (entry.host ?? 'block') : name] = page
}
const ids = Object.keys(entries)
const pockets = new Map(config.netease?.pocket?.map(s => [s.id, s]))
const samples = new Map()
const itemNames = document.createElement('datalist')
itemNames.id = 'cui-item-names'
for (const name of Object.keys(config.items ?? {})) {
    const option = document.createElement('option')
    option.value = name
    itemNames.append(option)
}
document.body.append(itemNames)
/** 正在运行的界面逻辑（切换界面时关闭，定时器随之取消） */
let disposePreview
/** 构建界面：defineUI 的界面返回控件树与预览用的表单内容（props 的默认值） */
const make = (id) => {
    if (entries[id] instanceof ContainerPage) {
        $('f-layout').disabled = false
        return { root: previewContainer(entries[id], $('f-layout').value), container: true }
    }
    const pocket = entries[id].pocket ?? pockets.get(id)
    $('f-layout').disabled = !pocket
    if (!pocket) $('f-layout').value = 'classic'
    const s = $('f-layout').value === 'pocket' ? pocket : entries[id]
    if (s instanceof Screen) {
        const { root, manifest } = s.build()
        // 预览材质表已将生成的方块图标登记在物品名下。
        if (config.items) manifest.items = Object.fromEntries(Object.entries(config.items).map(([name, spec]) =>
            [name, typeof spec === 'object' ? name : spec]))
        return { root, manifest, screen: s, form: s.previewForm(manifest) }
    }
    return { root: screenOf(s).build() }
}
const nav = document.querySelector('#screens nav')
const stage = document.getElementById('stage')
const $ = (id) => document.getElementById(id)
const log = (s) => { $('log').textContent = `${s}\n${$('log').textContent}`.slice(0, 2000) }

/** 界面里带服务端翻页的 Pages → 路由表 */
function findPaging(root, panelId) {
    let found
    const walk = (el) => {
        if (!found && el instanceof Pages) { const r = el.serverPaging(panelId); if (r.arrows.length || r.stay !== undefined) found = r }
        el.children.forEach(walk)
    }
    walk(root)
    return found
}

const outlines = signal(false)
let current

// 只修改本次会话的样例。原始表单按钮仍可在下方单独编辑。
function editProps(id, screen, patch) {
    const form = $('props'), fields = $('fields')
    fields.replaceChildren()
    $('prop-error').textContent = ''
    $('raw').open = !screen
    const readers = new Map()
    for (const [name, spec] of Object.entries(screen?.options.props ?? {})) {
        if (spec.type === Timer) continue
        const value = Object.hasOwn(samples.get(id) ?? {}, name) ? samples.get(id)[name] : _propDefault(id, name, spec)
        const label = document.createElement('label')
        const list = spec.type === Array
        const json = list || spec.type === Item
        label.textContent = name + (list ? ' · JSON 数组，最多 ' + spec.max + ' 项' : json ? ' · 物品名、路径、编号或 JSON' : '')
        const input = document.createElement(list ? 'textarea' : 'input')
        if (list) input.value = JSON.stringify(value, null, 2)
        else if (spec.type === Item) {
            input.setAttribute('list', itemNames.id)
            input.placeholder = '输入物品名，留空可清除'
            input.value = value == null ? '' : typeof value === 'string' && (value.includes(':') || value.startsWith('textures/'))
                ? value : JSON.stringify(value)
        } else if (spec.type === Boolean) {
            label.className = 'check'
            input.type = 'checkbox'
            input.checked = value
        } else {
            if (spec.type === Number) {
                input.type = 'number'
                input.step = 'any'
                input.required = true
            }
            input.value = value
        }
        label.append(input)
        fields.append(label)
        readers.set(name, () => {
            if (spec.type === Boolean) return input.checked
            if (spec.type === Number) return input.valueAsNumber
            if (!json) return input.value
            const raw = input.value.trim()
            if (!list) {
                if (!raw) return null
                if (/^[a-z0-9_.-]+:[a-z0-9_.-]+$/.test(raw) || raw.startsWith('textures/')) return raw
            }
            const data = JSON.parse(raw)
            const icon = v => typeof v === 'string' || (Number.isInteger(v) && v >= -2147483648 && v <= 2147483647)
            const item = v => icon(v) || (v && typeof v === 'object' &&
                (v.text !== undefined || v.icon !== undefined) && (v.text === undefined || typeof v.text === 'string') &&
                (v.icon === undefined || icon(v.icon)))
            if (list) {
                if (!Array.isArray(data) || data.length > spec.max) throw Error('请填写最多 ' + spec.max + ' 项的数组')
                if (!data.every(v => v == null || item(v))) throw Error('请填写文字、物品或 null')
            } else if (data != null && !item(data)) throw Error('请填写物品名、贴图路径、完整 idAux 或包含 text 或 icon 的物品')
            return data
        })
    }
    form.hidden = !readers.size
    form.onsubmit = e => {
        e.preventDefault()
        const props = Object.create(null)
        for (const [name, read] of readers) {
            try { props[name] = read() }
            catch (error) { $('prop-error').textContent = name + ' · ' + error.message; return }
        }
        $('prop-error').textContent = ''
        samples.set(id, props)
        if (e.submitter?.value === 'patch') {
            if (!patch(props)) $('prop-error').textContent = '界面已关闭，请点击「应用并重开」'
        } else show(id)
    }
    form.onreset = e => { e.preventDefault(); samples.delete(id); show(id) }
}

function describe(chain, manifest) {
    const result = []
    const seen = new Set()
    for (const { node, rect, z, scope, texture, itemIdAux } of chain) {
        const index = scope.collection?.name === 'form_buttons' ? scope.collection.index : undefined
        const action = manifest?.buttons.find(b => b.index === index)
        const matches = s => s.index === index || s.native?.index === index || s.rank?.index === index ||
            s.rich?.some(p => index >= p.start && index < p.start + 2 * (p.lines + 2 * p.icons))
        const data = index === undefined ? undefined : manifest?.data.find(d => d.slots.some(matches))
        const coords = [rect.x, rect.y, rect.w, rect.h].map(n => +n.toFixed(2))
        result.push(node.type + ' · ' + node.path, coords.join(', ') + ' · 层 ' + z)
        if (texture) result.push(texture)
        if (itemIdAux !== undefined) result.push('idAux ' + itemIdAux)
        if (seen.has(index)) { result.push(''); continue }
        seen.add(index)
        if (action) result.push(action.method + '(' + action.args.map(v => JSON.stringify(v)).join(', ') + ')')
        if (data) result.push(data.name + (data.kind === 'list' ? '[' + data.slots.findIndex(matches) + ']' : ''))
        result.push('')
    }
    return result.join('\n') || '这里没有可见控件'
}

function show(id) {
    current = id
    location.hash = encodeURIComponent(id)
    nav.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.dataset.id === id))
    disposePreview?.()
    disposePreview = undefined
    stage.innerHTML = ''
    const built = make(id)
    editProps(id, built.screen, props => runner?.patch(props))
    $('raw').hidden = !!built.container
    if (built.container) log('容器工作区 · 数字为槽号，真实物品、槽位读数和拖放需进游戏确认。')
    $('inspect').textContent = '点击控件查看路径、位置和尺寸'
    // defineUI 的界面：表单内容取 props 的默认值；其他界面取配置里的 preview.forms
    const form = built.form
        ? { buttons: built.form.buttons.map((b, i) => (built.form.icons[i] ? { text: b, icon: built.form.icons[i] } : b)) }
        : config.preview?.forms?.[id] ?? {}
    const viewport = config.preview?.viewport ?? [400, 240]
    const root = built.root
    const paging = findPaging(root, id)
    // 按钮：每行一个；行末写「 @ 图标路径」表示带图标的按钮
    const parse = () => ($('f-buttons').value ? $('f-buttons').value.split('\n') : []).map((line) => {
        const at = line.lastIndexOf(' @ ')
        return at >= 0 ? { text: line.slice(0, at), icon: line.slice(at + 3).trim() } : line
    })
    const own = () => Object.fromEntries(parse().map((b, i) => [i, b]))
    const texts = () => parse().map((b) => (typeof b === 'string' ? b : b.text))
    const icons = () => parse().map((b) => (typeof b === 'string' ? '' : b.icon ?? ''))

    $('f-title').value = form.title ?? id
    $('f-text').value = form.text ?? ''
    $('f-buttons').value = (form.buttons ?? []).map((b) => (typeof b === 'string' ? b : b.icon ? `${b.text} @ ${b.icon}` : b.text)).join('\n')
    const title = signal($('f-title').value), text = signal($('f-text').value), buttons = signal(texts()), buttonIcons = signal(icons())
    // defineUI 的界面：在浏览器中运行它的逻辑（共用 bedrock-cui/web 的 runScreenInBrowser）
    let runner, previewRef, disposed = false
    if (built.screen) {
        const updateForm = () => {
            if (disposed) return
            $('f-title').value = title.value
            $('f-buttons').value = buttons.value.map((text, i) => buttonIcons.value[i]
                ? text + ' @ ' + buttonIcons.value[i] : text).join('\n')
        }
        runner = runScreenInBrowser(built.screen, {
            props: samples.get(id), manifest: built.manifest, paging: built.screen.paging(), title, formButtons: buttons, formButtonIcons: buttonIcons,
            log: m => {
                if (!disposed) log(m === '界面已关闭' ? '界面已关闭（点击左侧的界面名重新打开）' : m)
            },
            onPatch: updateForm,
            onShow: () => {
                if (disposed) return
                updateForm()
                previewRef?.resetToggles()
                previewRef?.resetDrags()
                previewRef?.restartAnimations()
            },
        })
    }
    const sim = paging && !built.screen ? new ServerPagesPreview(paging, own) : undefined

    const box = document.createElement('div')
    stage.append(box)
    const scale = Number($('f-scale').value) || Math.max(1, Math.min(4, Math.floor((stage.clientWidth - 48) / viewport[0])))
    const preview = mountPreview(box, {
        root, viewport, scale, textures: TEXTURES, outlines,
        fonts: { unifont: '/@cui/font/unifont.hex.gz', ascii: '/@cui/font/ascii.png' },
        title: sim ? sim.title : title, formText: text, formButtons: sim ? sim.formButtons : buttons, formButtonIcons: sim ? sim.formButtonIcons : buttonIcons,
        onFormButton: (i, t) => {
            if (runner?.click(i)) return
            const before = sim?.current
            if (sim && sim.press(i, preview)) return log(sim.current === before ? `停留在 ${sim.current}（原地不动）` : `翻到 ${sim.current}`)
            const named = built.manifest?.buttons.find((b) => b.index === i)
            if (named) return log(`点击了按钮：游戏中调用 ${named.method}()`)
            log(`点击了表单按钮 ${i}「${t}」：游戏中表单关闭，脚本收到序号 ${i}`)
        },
    })
    previewRef = preview
    box.addEventListener('pointerdown', e => {
        if (!$('f-inspect').checked) return
        e.preventDefault()
        e.stopPropagation()
        const r = box.getBoundingClientRect()
        const chain = preview.inspectAt((e.clientX - r.left) / scale, (e.clientY - r.top) / scale)
        $('inspect').textContent = describe(chain, built.manifest)
    }, true)
    disposePreview = () => {
        disposed = true
        runner?.stop()
        preview.dispose()
    }
    $('f-title').oninput = () => { title.value = $('f-title').value }
    $('f-text').oninput = () => { text.value = $('f-text').value }
    $('f-buttons').oninput = () => { if (!sim) { buttons.value = texts(); buttonIcons.value = icons() } }

    const list = document.createElement('div')
    list.id = 'issues'
    for (const i of preview.issues()) {
        const d = document.createElement('div')
        d.textContent = `${i.level === 'error' ? '错误' : '警告'} ${i.rule} ${i.path}：${i.message}`
        list.append(d)
    }
    stage.append(list)
}

// 显示设置：字宽档案切换后重建界面（排版按当前档案计算）
$('f-inspect').onchange = () => { $('inspect').hidden = !$('f-inspect').checked }
const redisplay = () => { if (current) show(current) }
$('f-layout').onchange = redisplay
$('f-platform').onchange = () => { setMetricsProfile($('f-platform').value); redisplay() }
$('f-scale').onchange = redisplay
$('f-outlines').onchange = () => { outlines.value = $('f-outlines').checked }

for (const id of ids) {
    const a = document.createElement('a')
    a.href = '#'; a.textContent = id; a.dataset.id = id
    a.onclick = (e) => { e.preventDefault(); show(id) }
    nav.append(a)
}
const requested = decodeURIComponent(location.hash.slice(1))
if (ids.length) show(ids.includes(requested) ? requested : ids[0])
else stage.textContent = '请在配置中登记 screens 或 containers。'
