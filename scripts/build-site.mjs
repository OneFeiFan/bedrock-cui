/**
 * 生成手册网站：docs/guide/*.md → site-dist/*.html（GitHub Pages 用）。
 *   npm run build && node scripts/build-site.mjs [输出目录]
 * 正文用 Markdown；页面外框（顶栏、侧边栏、本页目录、上一页 / 下一页）用 bedrock-cui 的组件搭，由 bedrock-cui/dom 渲染成 HTML。
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { Marked } from 'marked'
import { Column, Label, Panel, Row } from 'bedrock-cui'
import { Html, Link, renderHtml } from 'bedrock-cui/dom'
import { encodePng } from 'bedrock-cui/node'
import { iconPng } from './build-icon.mjs'
import { ICON_16, ICON_32 } from '../docs/site/icon/icon.mjs'
import { build as viteBuild } from 'vite'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const guide = path.join(root, 'docs', 'guide')
const out = path.resolve(process.argv[2] ?? path.join(root, 'site-dist'))
const REPO = 'https://github.com/OneFeiFan/bedrock-cui'
const SITE_TITLE = 'bedrock-cui'

// ───────── 目录：从 index.md 读出分组与页面顺序 ─────────

const sections = []          // [{ title, pages: [{ file, title }] }]
for (const line of fs.readFileSync(path.join(guide, 'index.md'), 'utf8').split('\n')) {
    const h = line.match(/^#{2,3} (.+)/)
    if (h && h[1] !== '学习' && h[1] !== '组件' || (h && h[0].startsWith('### '))) { if (h[1] === '学习') continue; sections.push({ title: h[1], pages: [] }); continue }
    const l = line.match(/^- \[(.+?)\]\((.+?\.md)\)/)
    if (l && sections.length) sections.at(-1).pages.push({ file: l[2], title: l[1].replace(/`/g, '') })
}
const order = sections.flatMap((s) => s.pages)
// index.md 是手册目录（侧栏的分组与顺序也读它）：生成 contents.html，index.html 留给首页
const htmlName = (file) => (file === 'index.md' ? 'contents.html' : file.replace(/\.md$/, '.html'))

// ───────── Markdown ─────────

const slug = (text) => text.replace(/<[^>]+>/g, '').replace(/`/g, '').trim().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}\-_]/gu, '').toLowerCase()

/** 很小的代码高亮：注释、字符串、关键字、数字（js / bash） */
function highlight(code, lang) {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    if (!/^(js|ts|javascript|bash|sh)$/.test(lang)) return esc(code)
    const re = lang === 'bash' || lang === 'sh'
        ? /(#.*$)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|(\b(?:npm|npx|node|git|mkdir|cd)\b)/gm
        : /(\/\/.*$|\/\*[\s\S]*?\*\/)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|(\b(?:import|from|export|const|let|var|new|await|async|return|class|extends|if|else|for|of|in|function|this|super|true|false|null|undefined|static|get|set)\b)|(\b\d+(?:\.\d+)?\b)/gm
    let html = '', last = 0
    for (const m of code.matchAll(re)) {
        html += esc(code.slice(last, m.index))
        const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'k' : 'n'
        html += `<span class="tok-${cls}">${esc(m[0])}</span>`
        last = m.index + m[0].length
    }
    return html + esc(code.slice(last))
}

/** 「{1,4-9}」→ 行号集合 */
function lineSet(spec) {
    const set = new Set()
    for (const part of (spec ?? '').split(',').filter(Boolean)) {
        const [a, b] = part.split('-').map(Number)
        for (let i = a; i <= (b || a); i++) set.add(i)
    }
    return set
}

/**
 * 在线示例：```js preview=变量名 宽x高 —— 显示代码，并在下方用像素预览显示该变量（模拟屏幕 宽×高）。
 * 代码只能从 'bedrock-cui' 导入（改写成从 window.CUI 取用）。
 */
function previewScript(code, id, name, w, h, base, form, opts = {}) {
    const body = code.replace(/^import\s*\{([^}]*)\}\s*from\s*'bedrock-cui'\s*;?\s*$/gm, (_, names) => `const {${names}} = CUI`)
        // 示例是普通脚本：去掉 export（export default x 整行去掉，export const / function 只去掉关键字）
        .replace(/^export\s+default\s+\w+\s*;?\s*$/gm, '').replace(/^export\s+(?=const|let|function|class)/gm, '')
        .replace(/^export\s+(?=(function|const|class|let)\b)/gm, '')
    if (/^\s*import\s/m.test(body)) throw new Error(`在线示例只能从 'bedrock-cui' 导入：${id}`)
    const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    // 参数滑块：vary=W:60-240 —— 代码中的 const W = 数字 由滑块决定，拖动时重新运行
    const vary = opts.vary ? (() => {
        const [, v, lo, hi] = opts.vary.match(/^(\w+):(-?\d+)-(-?\d+)$/) ?? []
        const init = (code.match(new RegExp(`(?:const|let)\\s+${v}\\s*=\\s*(-?\\d+)`)) ?? [])[1]
        return v && init ? `<label class="ex-vary">${v} = <output>${init}</output><input type="range" min="${lo}" max="${hi}" value="${init}" data-var="${v}"></label>` : ''
    })() : ''
    const first = opts.first ?? 'code'
    return `<div class="example" data-id="${id}" data-name="${name.replace(/\(\)$/, '()')}" data-w="${w}" data-h="${h}" data-base="${base}"${form ? ` data-form="${form}"` : ''}>
<div class="ex-bar"><button type="button" data-tab="code"${first === 'code' ? ' class="on"' : ''}>代码</button><button type="button" data-tab="preview"${first === 'preview' ? ' class="on"' : ''}>预览</button><span class="ex-tools"><button type="button" class="ex-edit">修改并运行</button></span></div>
<div class="ex-pane ex-code"${first === 'code' ? '' : ' hidden'}>${opts.pre}</div>
<div class="ex-pane ex-preview"${first === 'preview' ? '' : ' hidden'}><div class="cui-preview" id="${id}"></div>${vary}<p class="cui-preview-note">预览：按游戏的排版规则绘制。英文字母的字形与游戏不同；界面贴图与物品图标以示意图代替（游戏中显示实际的贴图）。</p><p class="ex-error" hidden></p></div>
<script type="text/plain" class="ex-src">${esc(code)}</script>
</div>\n` +
        exampleScript(`${body}\nCUI_PREVIEW('${id}', ${name}, { w: ${w}, h: ${h}, base: '${base}'${form ? `, form: ${form}` : ''} })`, code)
}

/** 在线示例用到的字：构建结束时从完整 Unifont 中取出这些字形，做成预览用的小字体（缺字时预览再加载完整字体） */
const exampleChars = new Set()
/**
 * 示例的脚本：放进队列，等预览脚本加载后运行。预览脚本用 defer 加载，不再阻塞页面的显示
 * （先前它在 <head> 中同步加载，手机上要等它下载、执行完，正文才出来）
 */
function exampleScript(js, code) {
    for (const ch of code) exampleChars.add(ch)
    return `<script>(window.__cuiExamples = window.__cuiExamples || []).push(() => {\n${js.replace(/<\/script/g, '<\\/script')}\n})</script>\n`
}

function renderMarkdown(src, file) {
    const toc = []
    const base = '../'.repeat(file.split('/').length - 1)
    let previews = 0
    const marked = new Marked({
        renderer: {
            heading({ tokens, depth }) {
                const text = this.parser.parseInline(tokens)
                const id = slug(text)
                if (depth === 2) toc.push({ id, text: text.replace(/<[^>]+>/g, '') })
                return `<h${depth} id="${id}">${text}${depth > 1 ? ` <a class="anchor" href="#${id}">#</a>` : ''}</h${depth}>\n`
            },
            code({ text, lang = '' }) {
                const [language, spec] = [lang.split(/\s+/)[0], (lang.match(/\{([^}]*)\}/) ?? [])[1]]
                const marks = lineSet(spec)
                const lines = highlight(text, language).split('\n').map((l, i) => `<span class="line${marks.has(i + 1) ? ' hl' : ''}">${l || ' '}</span>`)
                const note = marks.size ? '<p class="code-note">绿色背景的行是相对上一段代码新增或修改的部分。</p>\n' : ''
                // 每个代码块都带「复制」按钮
                const pre = `<div class="codebox"><button type="button" class="copy">复制</button><pre class="code" data-lang="${language}"><code>${lines.join('')}</code></pre></div>\n${note}`
                const pv = lang.match(/preview=(\w+(?:\(\))?)(?:\s+(\d+)x(\d+))?/)
                if (!pv) return pre
                const form = (lang.match(/form=(\w+)/) ?? [])[1]
                const vary = (lang.match(/vary=(\S+)/) ?? [])[1]
                // 学习章节：代码优先（正文逐段讲解代码）；组件页：预览优先（展示组件的样子）
                // 先显示哪一页：组件页先显示预览，章节先显示代码；代码块可以用 first=preview / first=code 指定（例如动画先显示预览）
                const first = lang.match(/\bfirst=(code|preview)\b/)?.[1] ?? (file.startsWith('components/') ? 'preview' : 'code')
                return previewScript(text, `pv-${++previews}`, pv[1], Number(pv[2] ?? 240), Number(pv[3] ?? 140), base, form, { pre, vary, first })
            },
            link({ href, title, tokens }) {
                const text = this.parser.parseInline(tokens)
                let url = href
                if (!/^(https?:|#|mailto:)/.test(href)) {
                    const [p, hash] = href.split('#')
                    const abs = path.resolve(path.dirname(path.join(guide, file)), p)
                    if (abs.startsWith(guide) && p.endsWith('.md')) url = htmlName(p) + (hash ? `#${slug(decodeURIComponent(hash))}` : '')
                    else url = `${REPO}/tree/master/${path.relative(root, abs).replace(/\\/g, '/')}`
                }
                return `<a href="${url}"${title ? ` title="${title}"` : ''}>${text}</a>`
            },
        },
    })
    // 提示框：::: tip / warning / details 标题 … :::
    const names = { tip: '提示', warning: '注意', learn: '本节内容' }
    const body = src.replace(/^::: (tip|warning|details|learn)(?: (.*))?\n([\s\S]*?)^:::\s*$/gm, (_, kind, title, inner) => {
        const content = marked.parse(inner)
        if (kind === 'details') return `<details class="callout details"><summary>${title ?? '详细说明'}</summary>\n${content}</details>\n`
        return `<div class="callout ${kind}"><p class="callout-title">${title ?? names[kind]}</p>\n${content}</div>\n`
    })
    const html = marked.parse(body)
    return { html, toc, previews, title: (src.match(/^# (.+)$/m) ?? [, file])[1].replace(/`/g, '') }
}

// ───────── 页面外框：用 bedrock-cui 的组件搭 ─────────

function frame(page, current, prefix) {
    const link = (href, text, className) => new Link(prefix + href, text).setClassName(className)

    const top = new Row().setClassName('topbar').add(
        // 窄屏：☰ 打开侧栏（侧栏从左侧滑出）
        new Html('<button class="menu" type="button" aria-label="打开目录">☰</button>', 'span'),
        link('index.html', SITE_TITLE, 'brand'),
        new Panel().setGrow(),
        link('introduction.html', '指南', 'nav'),
        link('components/panel.html', '组件', 'nav'),
        link('reference/api-core.html', '参考', 'nav'),
        new Link(REPO, 'GitHub').setClassName('nav'),
    )

    const side = new Column().setClassName('sidebar')
    // 窄屏时顶栏的链接收进侧栏
    side.add(new Column().setClassName('side-nav').add(
        link('introduction.html', '指南', 'side-link'), link('components/panel.html', '组件', 'side-link'),
        link('reference/api-core.html', '参考', 'side-link'), new Link(REPO, 'GitHub').setClassName('side-link'),
    ))
    for (const s of sections) {
        side.add(new Label(s.title).setClassName('side-title'))
        for (const p of s.pages) side.add(link(htmlName(p.file), p.title, p.file === current ? 'side-link active' : 'side-link'))
    }

    const i = order.findIndex((p) => p.file === current)
    const pager = new Row().setClassName('pager')
    if (i > 0) pager.add(link(htmlName(order[i - 1].file), `‹ ${order[i - 1].title}`, 'prev'))
    pager.add(new Panel().setGrow())
    if (i >= 0 && i < order.length - 1) pager.add(link(htmlName(order[i + 1].file), `${order[i + 1].title} ›`, 'next'))

    const toc = new Column().setClassName('toc')
    if (page.toc.length) {
        toc.add(new Label('本页目录').setClassName('toc-title'))
        for (const t of page.toc) toc.add(new Link(`#${t.id}`, t.text).setClassName('toc-link'))
    }

    // 窄屏：正文开头的可折叠目录（宽屏用右侧的本页目录）
    const mobileToc = page.toc.length
        ? `<details class="mobile-toc"><summary>本页目录</summary>${page.toc.map((t) => `<a href="#${t.id}">${t.text}</a>`).join('')}</details>`
        : ''
    const main = new Column().setClassName('main').add(
        new Html(mobileToc + page.html, 'article').setClassName('content'),
        pager,
        new Link(`${REPO}/edit/master/docs/guide/${current}`, '在 GitHub 上编辑此页').setClassName('edit'),
    )

    return new Column().setClassName('page').add(top, new Row().setClassName('layout').add(side, main, toc))
}

// ───────── 输出 ─────────

fs.rmSync(out, { recursive: true, force: true })
const files = []
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : f.endsWith('.md') && f !== 'WRITING.md' && files.push(path.relative(guide, p).replace(/\\/g, '/')) } }
walk(guide)

for (const file of files) {
    const page = renderMarkdown(fs.readFileSync(path.join(guide, file), 'utf8'), file)
    const prefix = '../'.repeat(file.split('/').length - 1)
    const body = renderHtml(frame(page, file, prefix))
    const doc = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title} | ${SITE_TITLE}</title>
<link rel="stylesheet" href="${prefix}site.css">
<link rel="icon" type="image/png" sizes="32x32" href="${prefix}favicon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="${prefix}favicon-16.png">
<link rel="apple-touch-icon" href="${prefix}apple-touch-icon.png">${page.previews ? `\n<script src="${prefix}assets/cui-preview.js" defer></script>` : ''}
</head>
<body>
${body}
<div class="backdrop"></div>
<script>
// 窄屏的侧栏：☰ 打开，点遮罩或链接收起
const toggle = (open) => document.body.classList.toggle('nav-open', open)
document.querySelector('.menu').addEventListener('click', () => toggle(!document.body.classList.contains('nav-open')))
document.querySelector('.backdrop').addEventListener('click', () => toggle(false))
document.querySelectorAll('.sidebar a').forEach((a) => a.addEventListener('click', () => toggle(false)))

</script>
<script src="${prefix}site.js"></script>
</body>
</html>
`
    const to = path.join(out, htmlName(file))
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, doc)
}
fs.copyFileSync(path.join(root, 'docs', 'site', 'site.css'), path.join(out, 'site.css'))

// 项目图标（docs/site/icon/icon.mjs）：标签页 16 / 32、主屏幕 180（不透明，四周留深色）、首页的大图标 192
fs.writeFileSync(path.join(out, 'favicon-16.png'), iconPng(ICON_16, 1))
fs.writeFileSync(path.join(out, 'favicon-32.png'), iconPng(ICON_32, 1))
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), iconPng(ICON_32, 5, 10, [28, 27, 26]))
fs.writeFileSync(path.join(out, 'icon-192.png'), iconPng(ICON_32, 6))

// ───────── 首页（docs/site/home）：游戏风格，商店界面由预览引擎真实运行，数字在构建时统计 ─────────
{
    const home = path.join(root, 'docs', 'site', 'home')
    const shopCode = fs.readFileSync(path.join(home, 'shop.screen.mjs'), 'utf8').trimEnd()
    const shopScript = shopCode.replace(/^import\s*\{([^}]*)\}\s*from\s*'bedrock-cui'\s*;?\s*$/gm, (_, names) => `const {${names}} = CUI`)
        .replace(/^export\s+default\s+\w+\s*;?\s*$/gm, '')
    // 真机规则：各表格的数据行；静态检查：lint.md 的规则行；在线示例：手册中 preview= 的代码块
    const rulesMd = fs.readFileSync(path.join(guide, 'reference', 'rules.md'), 'utf8').split('\n')
    const rules = rulesMd.filter((l, i) => l.startsWith('| ') && !/^\|\s*-/.test(l) && !/^\|\s*-/.test(rulesMd[i + 1] ?? '')).length
    const lint = (fs.readFileSync(path.join(guide, 'reference', 'lint.md'), 'utf8').match(/^\| `[a-z-]+` \|/gm) ?? []).length
    const examples = files.reduce((n, f) => n + (fs.readFileSync(path.join(guide, f), 'utf8').match(/^```js[^\n]*preview=/gm) ?? []).length, 0)
    const html = fs.readFileSync(path.join(home, 'index.html'), 'utf8')
        .replace('<!--SHOP_CODE-->', highlight(shopCode, 'js'))
        .replace('<!--SHOP_PREVIEW-->', `<div class="cui-preview" id="home-shop"></div>\n${exampleScript(`${shopScript}\nCUI_PREVIEW('home-shop', shop, { w: 168, h: 92, base: '' })`, shopScript)}`)
        .replace('<!--STAT:rules-->', String(rules)).replace('<!--STAT:lint-->', String(lint)).replace('<!--STAT:examples-->', String(examples))
    fs.writeFileSync(path.join(out, 'index.html'), html)
    fs.copyFileSync(path.join(home, 'home.css'), path.join(out, 'home.css'))
}

// ───────── 像素字体（GNU Unifont 的子集，SIL OFL 1.1）：首页、各页标题、侧栏与界面上的固定文字 ─────────
{
    const fonts = path.join(root, 'docs', 'site', 'fonts')
    fs.mkdirSync(path.join(out, 'fonts'), { recursive: true })
    for (const f of ['unifont-site.woff2', 'LICENSE.txt']) fs.copyFileSync(path.join(fonts, f), path.join(out, 'fonts', f))
    // 用像素字体显示的文字都要在子集里（改了标题或首页的文字后运行 python3 scripts/subset-site-font.py）
    const have = new Set(fs.readFileSync(path.join(fonts, 'unifont-site.chars'), 'utf8'))
    const homeText = fs.readFileSync(path.join(out, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<(script|style|pre)[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ')
    const headings = files.flatMap((f) => fs.readFileSync(path.join(guide, f), 'utf8').split('\n').filter((l) => /^#{1,3} /.test(l)))
    const used = new Set([...homeText, ...headings.join(''), ...fs.readFileSync(path.join(guide, 'index.md'), 'utf8')])
    const missing = [...used].filter((c) => c.trim() && !have.has(c))
    if (missing.length) console.warn(`像素字体的子集中没有这些字：${missing.join('')}——运行 python3 scripts/subset-site-font.py`)
}
fs.copyFileSync(path.join(root, 'docs', 'site', 'site.js'), path.join(out, 'site.js'))

// 在线示例：浏览器脚本（bedrock-cui + 预览）、替代贴图、Unifont
await viteBuild({
    configFile: false, logLevel: 'warn',
    resolve: { alias: [{ find: /^bedrock-cui\/web$/, replacement: path.join(root, 'dist', 'web', 'index.js') }, { find: /^bedrock-cui$/, replacement: path.join(root, 'dist', 'index.js') }] },
    build: { outDir: path.join(out, 'assets'), emptyOutDir: false, lib: { entry: path.join(root, 'scripts', 'site-preview-entry.js'), formats: ['iife'], name: 'CUIPreviewBundle', fileName: () => 'cui-preview.js' } },
})
const png = (w, h, px) => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(px(x, y) ?? [0, 0, 0, 0], (y * w + x) * 4); return encodePng(w, h, d) }
const edge = (x, y, n = 16) => Math.min(x, y, n - 1 - x, n - 1 - y)
const tex = path.join(out, 'assets', 'textures')
fs.mkdirSync(tex, { recursive: true })
fs.writeFileSync(path.join(tex, 'dialog.png'), png(16, 16, (x, y) => {
    const e = edge(x, y)
    if (e === 0) return (x === 0 || x === 15) && (y === 0 || y === 15) ? null : [0, 0, 0, 255]
    if (e === 1) return x === 1 || y === 1 ? [255, 255, 255, 255] : [85, 85, 85, 255]
    return [198, 198, 198, 255]
}))
fs.writeFileSync(path.join(tex, 'purple.png'), png(16, 16, (x, y) => (edge(x, y) === 1 ? [80, 10, 170, 255] : [16, 0, 16, 255])))
fs.writeFileSync(path.join(tex, 'white.png'), png(2, 2, () => [255, 255, 255, 255]))
// 原版 textures/ui/white 的样子：15×15，四周 2 像素黑边（不是纯色——预览与游戏一致）
fs.writeFileSync(path.join(tex, 'white_vanilla.png'), png(15, 15, (x, y) => (x < 2 || y < 2 || x > 12 || y > 12 ? [0, 0, 0, 255] : [255, 255, 255, 255])))
// 物品图标：自己画的示意图标（原版贴图是 Mojang 的资源，不随网站发布）。手册示例中的 textures/items/diamond、
// stick、diamond_sword 在预览中显示为宝石、木棍、剑；游戏中显示实际的贴图
{
    const draw = (file, art, pal) => fs.writeFileSync(path.join(tex, file), png(16, 16, (x, y) => pal[art[y][x]] ?? null))
    const gem = ['........', '..aaaa..', '.bdbbbb.', '.cccccc.', '..bbbb..', '...aa...', '........', '........']
    const gemPal = { a: [30, 107, 102, 255], b: [47, 181, 172, 255], c: [110, 227, 217, 255], d: [216, 255, 251, 255] }
    draw('gem.png', gem.flatMap((r) => [r, r]).map((r) => [...r].flatMap((c) => [c, c]).join('')), gemPal)
    draw('stick.png', [
        '................', '................', '................', '............ab..',
        '...........abb..', '..........abb...', '.........abb....', '........abb.....',
        '.......abb......', '......abb.......', '.....abb........', '....abb.........',
        '...abb..........', '...bb...........', '................', '................',
    ], { a: [176, 126, 70, 255], b: [107, 68, 35, 255] })
    // 熔炉式的进度箭头（22 × 15）：空箭头为灰色，满箭头为白色
    const inArrow = (x, y) => (y >= 5 && y <= 9 && x <= 13) || (x >= 13 && x <= 21 && Math.abs(y - 7) <= (21 - x) * 7 / 8)
    fs.writeFileSync(path.join(tex, 'arrow_inactive.png'), png(22, 15, (x, y) => (inArrow(x, y) ? [139, 139, 139, 255] : null)))
    fs.writeFileSync(path.join(tex, 'arrow_active.png'), png(22, 15, (x, y) => (inArrow(x, y) ? [255, 255, 255, 255] : null)))
    draw('sword.png', [
        '................', '.............kk.', '............kwk.', '...........kwk..',
        '..........kwk...', '.........kwk....', '........kwk.....', '.......kwk......',
        '..gg..kwk.......', '...gg.wk........', '....ggg.........', '....hgg.........',
        '...hh..g........', '..hh............', '.pp.............', '................',
    ], { k: [58, 143, 138, 255], w: [216, 244, 242, 255], g: [74, 58, 42, 255], h: [138, 90, 43, 255], p: [96, 96, 96, 255] })
}
const unifont = path.join(process.env.BEDROCK_CUI_FONT_DIR ?? path.join(os.homedir(), '.cache', 'bedrock-cui', 'font'), 'unifont.hex.gz')
if (fs.existsSync(unifont)) {
    fs.mkdirSync(path.join(out, 'font'), { recursive: true })
    fs.copyFileSync(unifont, path.join(out, 'font', 'unifont.hex.gz'))
    // 预览用的小字体：只含在线示例用到的字（以及全部可打印 ASCII、§ 与 Paragraph 在运行时插入的不换行空格）；
    // 读者改了示例、用到别的字时，预览再加载完整字体
    const want = new Set([...exampleChars].map((c) => c.codePointAt(0)))
    for (let c = 0x20; c < 0x7f; c++) want.add(c)
    want.add(0xa7); want.add(0xa0)
    const subset = zlib.gunzipSync(fs.readFileSync(unifont)).toString('utf8').split('\n').filter((l) => want.has(parseInt(l.slice(0, l.indexOf(':')), 16))).join('\n') + '\n'
    fs.writeFileSync(path.join(out, 'font', 'unifont-examples.hex.gz'), zlib.gzipSync(subset, { level: 9 }))
    console.log(`预览字体：在线示例用到 ${want.size} 个字 → font/unifont-examples.hex.gz（${fs.statSync(path.join(out, 'font', 'unifont-examples.hex.gz')).size} 字节）`)
    fs.writeFileSync(path.join(out, 'font', 'LICENSE.txt'), `unifont.hex.gz — GNU Unifont 16.0.04
unifont-examples.hex.gz — 从 unifont.hex.gz 中取出在线示例用到的字形（子集，字形未改动）
Copyright (C) 1998-2024 Roman Czyborra, Paul Hardy, Qianqian Fang, Andrew Miller, Johnnie Weaver, David Corbett, Nils Moskopp, Rebecca Bettencourt, et al.
GNU Unifont 采用 GNU GPLv2+（含字体嵌入例外）与 SIL Open Font License 1.1 双许可；此处按 SIL OFL 1.1 再发布，字形未作修改。
项目：https://unifoundry.com/unifont/
许可全文：https://openfontlicense.org/open-font-license-official-text/
`)
}
else console.warn('没有 Unifont（node scripts/fetch-fonts.mjs --no-ascii）：在线示例的文字会改用系统字体')
fs.writeFileSync(path.join(out, '.nojekyll'), '')
console.log(`网站：${files.length} 页 → ${out}`)
