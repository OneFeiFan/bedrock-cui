import { Anchor, Close, Color, Draggable, Image, Label, Length, Link, Page, Panel, Paragraph, Tabs, Texture, defineUI } from 'bedrock-cui'
import { ACHIEVEMENTS, ACHIEVEMENT_BY_ID } from '../data/achievements.mjs'

const T = 'textures/legacy_achievements/'
export const DEMO_IDS = ['openInventory', 'mineWood', 'buildWorkBench', 'buildPickaxe', 'buildFurnace', 'acquireIron', 'buildBetterPickaxe', 'buildSword']
const encode = ids => `|${ids.join('|')}|`
export const decodeEarned = text => new Set(String(text).split('|').filter(id => ACHIEVEMENT_BY_ID[id]))
export function lockedDistance(a, earned) {
  let distance = 0, node = a
  while (node && !earned.has(node.id)) { distance++; node = ACHIEVEMENT_BY_ID[node.parent] }
  return distance
}
export function nodeStatus(a, earned, reveal) {
  if (earned.has(a.id)) return 'done'
  if (!a.parent || earned.has(a.parent)) return 'available'
  return !reveal && lockedDistance(a, earned) > 4 ? 'hidden' : 'locked'
}
const pic = (name, x, y, w, h) => new Image(T + name).setKeepRatio(false).setRect(x, y, w, h)
const rect = (color, x, y, w, h) => new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex(color)).setRect(x, y, w, h)
const text = (value, x, y, w, h = 10, color = '#404040') => new Label(value).setColor(Color.hex(color)).setAlign('left').setShadow(false).setLayer(12).setRect(x, y, w, h)
function border(color, w, h) { return [rect(color,0,0,w,1), rect(color,0,Length.from(h).minus(1),w,1), rect(color,0,0,1,h), rect(color,Length.from(w).minus(1),0,1,h)] }
function closeMark(color) {
  return Array.from({length:7},(_,i)=>[rect(color,3+i,3+i,1,1),...(i===3?[]:[rect(color,9-i,3+i,1,1)])])
}
function connector(graph, child, state) {
  const parent = ACHIEVEMENT_BY_ID[child.parent]
  const x = child.x*24+11, y = child.y*24+11, px = parent.x*24+11, py = parent.y*24+11
  for (const [status, color] of [['done','#637d36'], ['available','#8c8c8c'], ['locked','#343434']]) {
    const line = new Panel().setVisible(state.eq(status)).setRect(0, 0, 1, 1).setLayer(1)
    if(x !== px) line.add(rect(color,Math.min(x,px),y,Math.abs(x-px)+1,1))
    if(y !== py) line.add(rect(color,px,Math.min(y,py),1,Math.abs(y-py)+1))
    graph.add(line)
  }
}
function node(a, state) {
  const b = new Link('achievement_details:'+a.id).setName('node_'+a.id).setRect(a.x*24-2, a.y*24-2,26,26).setLayer(3)
  for (const [status, tint] of [['done','#ffffff'],['available','#bfbfbf'],['locked','#555555']]) {
    const appearance = new Panel().setVisible(state.eq(status)).setRect(0,0,26,26)
    appearance.add(pic(a.special?'node_special':'node',0,0,26,26).setColor(Color.hex(tint)))
    appearance.add(new Image(a.icon).setColor(Color.hex(status==='locked'?'#666666':'#ffffff')).setRect(5,5,16,16).setLayer(1))
    b.add(appearance)
  }
  b.setVisible(state.ne('hidden'))
  b.hover.add(new Panel().setRect(0,0,26,26).setLayer(6).add(border('#f7f3d2',26,26)))
  b.selected.add(new Panel().setRect(0,0,26,26).setLayer(6).add(border('#ffe87a',26,26)))
  return b
}
function detailPage(a, state) {
  const full = Length.pct(100)
  const page = new Page().setName('detail_page_'+a.id)
  // Both links stay in the current form. A self-link on the card also consumes
  // native input: a visual Panel alone does not block the map's toggles.
  page.add(new Link('achievement_details:none').setName('detail_backdrop_'+a.id).setRect(4,20,full.minus(8),full.minus(24)))
  const detail = new Link('achievement_details:'+a.id).setName('details_'+a.id).setRect(0,0,280,108).setAnchor(Anchor.CENTER).setLayer(1)
  detail.add(rect('#100b18',0,0,full,108),border('#51366c',full,108))
  detail.add(new Image(a.icon).setRect(10,10,20,20).setLayer(2))
  detail.add(text(`${a.special?'§e':'§f'}${a.title}`,38,10,232,20,'#ffffa0'))
  for (const [status, label] of [['done','§a已获得'],['available','§e可解锁'],['locked','§7尚未解锁']]) {
    detail.add(text(label,38,33,232,10,'#c8c8c8').setVisible(state.eq(status)))
  }
  detail.add(new Paragraph(a.criterionDescription,260).setColor(Color.hex('#d0d0d0')).setAlign('left').setShadow(false).setLayer(12).setRect(10,51,260,32))
  detail.add(text(a.parent?`前置：${ACHIEVEMENT_BY_ID[a.parent].title}`:'起始成就 · 无前置条件',10,85,260,20,'#aaa5ad'))
  page.add(detail)
  return page
}
function achievementPage(data) {
  // 属性首次读取的顺序决定表单通道，保留标题、计数、34 个状态的原有顺序。
  const { headerTitle, countText, statuses } = data
  const full = Length.pct(100)
  const root = new Page().setName('legacy_achievements').setSize(full.minus(16),full.minus(16)).setMaxSize(512,304)
  // Pixel bevels keep a thin frame at every viewport size. Stretching the old
  // 256x202 artwork would also enlarge its 16-pixel side borders.
  root.add(rect('#c6c6c6',0,0,full,full), border('#101010',full,full))
  root.add(rect('#ffffff',1,1,full.minus(2),1),rect('#ffffff',1,1,1,full.minus(2)))
  root.add(rect('#555555',1,full.minus(2),full.minus(2),1),rect('#555555',full.minus(2),1,1,full.minus(2)))
  root.add(text(headerTitle,8,6,100), text(countText,-30,6,64).setAnchor(Anchor.TOP_RIGHT).setAlign('right'))
  root.add(rect('#373737',3,19,full.minus(6),full.minus(22)))
  const viewport = new Panel().setName('map_viewport').setClip().setRect(4,20,full.minus(8),full.minus(24)).setLayer(2)
  const xMover = new Panel().setName('map_x').setRect(-48,0,1,1).setAnchor(Anchor.TOP_CENTER)
  const yMover = new Panel().setName('map_y').setRect(0,72,1,1)
  const canvas = new Draggable().setName('map_drag').setRect(-400,-320,1024,1024)
  const graph = new Panel().setName('map_graph').setRect(400,320,1,1)
  // Preserve the background's pixel scale instead of stretching its ores.
  for (const x of [-640,0]) for (const y of [-640,0]) graph.add(pic('background',x,y,640,640))
  ACHIEVEMENTS.forEach((a,i) => { if(a.parent) connector(graph,a,statuses[i]) })
  graph.add(ACHIEVEMENTS.map((a, i) => node(a, statuses[i])))
  root.add(viewport.add(xMover.add(yMover.add(canvas.add(graph)))))
  const close = new Close().setName('close').setRect(-4,3,14,14).setAnchor(Anchor.TOP_RIGHT).setLayer(30)
  close.default.add(closeMark('#404040'))
  close.hover.add(rect('#b54d45',0,0,14,14),closeMark('#ffffff'))
  close.pressed.add(rect('#80352f',0,0,14,14),closeMark('#ffffff'))
  root.add(close)
  // The map is outside this client-only group, so opening/closing a detail never
  // recreates its Draggable or discards the client's accumulated offset.
  root.add(new Tabs({
    none: () => new Page(),
    ...Object.fromEntries(ACHIEVEMENTS.map((a,i)=>[a.id,()=>detailPage(a,statuses[i])])),
  }).setName('achievement_details').startAt('none').setLayer(19))
  return root
}

export default defineUI({
  id:'cui_ui:legacy_achievements',
  props:{earned:{type:String,default:encode(DEMO_IDS)},demo:{type:Boolean,default:true}},
  computed:{
    effectiveEarned(){return decodeEarned(this.earned)},
    statuses(){return ACHIEVEMENTS.map(a=>nodeStatus(a,this.effectiveEarned,false))},
    headerTitle(){return this.demo?'成就 · 演示':'成就'},
    countText(){return `${this.effectiveEarned.size} / ${ACHIEVEMENTS.length}`},
  },
  page:achievementPage,
})
