import { Anchor, Button, Close, Color, Draggable, Image, Label, Length, Page, Panel, Texture, defineUI } from 'bedrock-cui'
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
const place = (el, x, y, w, h) => el.setAnchor(Anchor.TOP_LEFT).setOffset(x, y).setSize(w, h)
const pic = (name, x, y, w, h) => place(new Image(T + name).setKeepRatio(false), x, y, w, h)
const rect = (color, x, y, w, h) => place(new Image(Texture.SOLID).setKeepRatio(false).setColor(Color.hex(color)), x, y, w, h)
const text = (value, x, y, w, h = 10, color = '#404040') => place(new Label(value).setColor(Color.hex(color)).setAlign('left').setShadow(false).setLayer(12), x, y, w, h)
function border(color, w, h) { return [rect(color,0,0,w,1), rect(color,0,Length.from(h).minus(1),w,1), rect(color,0,0,1,h), rect(color,Length.from(w).minus(1),0,1,h)] }
function closeMark(color) {
  return Array.from({length:7},(_,i)=>[rect(color,3+i,3+i,1,1),...(i===3?[]:[rect(color,9-i,3+i,1,1)])]).flat()
}
function connector(graph, child, state) {
  const parent = ACHIEVEMENT_BY_ID[child.parent]
  const x = child.x*24+11, y = child.y*24+11, px = parent.x*24+11, py = parent.y*24+11
  for (const [status, color] of [['done','#637d36'], ['available','#8c8c8c'], ['locked','#343434']]) {
    const line = place(new Panel().setVisible(state.eq(status)), 0, 0, 1, 1).setLayer(1)
    if(x !== px) line.add(rect(color,Math.min(x,px),y,Math.abs(x-px)+1,1))
    if(y !== py) line.add(rect(color,px,Math.min(y,py),1,Math.abs(y-py)+1))
    graph.add(line)
  }
}
function node(a, state, selected, select) {
  const b = place(new Button().onClick(select,a.id).setName('node_'+a.id), a.x*24-2, a.y*24-2,26,26).setLayer(3)
  for (const [status, tint] of [['done','#ffffff'],['available','#bfbfbf'],['locked','#555555']]) {
    const appearance = place(new Panel().setVisible(state.eq(status)),0,0,26,26)
    appearance.add(pic(a.special?'node_special':'node',0,0,26,26).setColor(Color.hex(tint)))
    appearance.add(place(new Image(a.icon).setColor(Color.hex(status==='locked'?'#666666':'#ffffff')),5,5,16,16).setLayer(1))
    b.add(appearance)
  }
  b.setVisible(state.ne('hidden'))
  b.hover.add(place(new Panel(),0,0,26,26).setLayer(6).add(...border('#f7f3d2',26,26)))
  b.pressed.add(place(new Panel(),0,0,26,26).setLayer(6).add(...border('#ffff7c',26,26)))
  b.add(place(new Panel().setVisible(selected.eq(a.id)),0,0,26,26).setLayer(5).add(...border('#ffe87a',26,26)))
  return b
}
function achievementPage(d) {
  const full = Length.pct(100)
  const root = new Page().setName('legacy_achievements').setSize(full.minus(16),full.minus(16)).setMaxSize(512,304)
  // Pixel bevels keep a thin frame at every viewport size. Stretching the old
  // 256x202 artwork would also enlarge its 16-pixel side borders.
  root.add(rect('#c6c6c6',0,0,full,full), ...border('#101010',full,full))
  root.add(rect('#ffffff',1,1,full.minus(2),1),rect('#ffffff',1,1,1,full.minus(2)))
  root.add(rect('#555555',1,full.minus(2),full.minus(2),1),rect('#555555',full.minus(2),1,1,full.minus(2)))
  root.add(text(d.headerTitle,8,6,100), text(d.countText,-30,6,64).setAnchor(Anchor.TOP_RIGHT).setAlign('right'))
  root.add(rect('#373737',3,19,full.minus(6),full.minus(22)))
  const viewport = place(new Panel().setName('map_viewport').setClip(),4,20,full.minus(8),full.minus(24)).setLayer(2)
  const xMover = place(new Panel().setName('map_x'),-48,0,1,1).setAnchor(Anchor.TOP_CENTER)
  const yMover = place(new Panel().setName('map_y'),0,72,1,1)
  const canvas = place(new Draggable().setName('map_drag'),-400,-320,1024,1024)
  const graph = place(new Panel().setName('map_graph'),400,320,1,1)
  // Preserve the background's pixel scale instead of stretching its ores.
  for (const x of [-640,0]) for (const y of [-640,0]) graph.add(pic('background',x,y,640,640))
  ACHIEVEMENTS.forEach((a,i) => { if(a.parent) connector(graph,a,d.statuses[i]) })
  ACHIEVEMENTS.forEach((a,i) => graph.add(node(a,d.statuses[i],d.selected,d.select)))
  canvas.add(graph); yMover.add(canvas); xMover.add(yMover); viewport.add(xMover); root.add(viewport)
  const close = place(new Close().setName('close'),-4,3,14,14).setAnchor(Anchor.TOP_RIGHT).setLayer(30)
  close.default.add(...closeMark('#404040'))
  close.hover.add(rect('#b54d45',0,0,14,14),...closeMark('#ffffff'))
  close.pressed.add(rect('#80352f',0,0,14,14),...closeMark('#ffffff'))
  root.add(close)
  // A touch/gamepad friendly detail card. The map itself retains the original geometry.
  const detailHitRegion = place(new Panel().setClip(),4,20,full.minus(8),full.minus(24)).setLayer(19)
  detailHitRegion.add(place(new Button().onClick(d.dismiss).setName('detail_backdrop').setVisible(d.detailsOpen),0,0,512,304))
  root.add(detailHitRegion)
  const detail = place(new Panel().setName('details').setVisible(d.detailsOpen),0,0,280,108).setAnchor(Anchor.CENTER).setLayer(20)
  detail.add(rect('#100b18',0,0,full,108),...border('#51366c',full,108))
  detail.add(place(new Image(d.detailIcon),10,10,20,20).setLayer(2))
  detail.add(text(d.detailTitle,38,10,232,20,'#ffffa0'),text(d.detailState,38,33,232,10,'#c8c8c8'))
  detail.add(text(d.detailDescription,10,51,260,32,'#d0d0d0'),text(d.detailParent,10,85,260,20,'#aaa5ad'))
  root.add(detail)
  return root
}

export default defineUI({
  id:'cui_ui:legacy_achievements',
  props:{earned:{type:String,default:encode(DEMO_IDS)},demo:{type:Boolean,default:true}},
  state(){return {selected:'buildWorkBench',detailsOpen:false}},
  computed:{
    effectiveEarned(){return decodeEarned(this.earned)},
    statuses(){return ACHIEVEMENTS.map(a=>nodeStatus(a,this.effectiveEarned,false))},
    headerTitle(){return this.demo?'成就 · 演示':'成就'},
    countText(){return `${this.effectiveEarned.size} / 34`},
    detailIcon(){return {text:'',icon:ACHIEVEMENT_BY_ID[this.selected].icon}},
    detailTitle(){const a=ACHIEVEMENT_BY_ID[this.selected];return `${a.special?'§e':'§f'}${a.title}`},
    detailState(){const s=nodeStatus(ACHIEVEMENT_BY_ID[this.selected],this.effectiveEarned,true);return s==='done'?'§a已获得':s==='available'?'§e可解锁':'§7尚未解锁'},
    detailDescription(){return ACHIEVEMENT_BY_ID[this.selected].criterionDescription},
    detailParent(){const a=ACHIEVEMENT_BY_ID[this.selected];return a.parent?`前置：${ACHIEVEMENT_BY_ID[a.parent].title}`:'起始成就 · 无前置条件'},
  },
  methods:{
    select(id){if(!ACHIEVEMENT_BY_ID[id])return;this.selected=id;this.detailsOpen=true},
    dismiss(){this.detailsOpen=false},
  },
  page:achievementPage,
})
