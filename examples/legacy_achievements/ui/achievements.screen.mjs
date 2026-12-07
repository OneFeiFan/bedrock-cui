import { Anchor, Button, Close, Color, Draggable, Image, Label, Page, Panel, Size, Texture, defineUI } from 'bedrock-cui'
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
function border(color, w, h) { return [rect(color,0,0,w,1), rect(color,0,h-1,w,1), rect(color,0,0,1,h), rect(color,w-1,0,1,h)] }
function button(label, x, y, w, method, ...args) {
  const b = place(new Button().onClick(method, ...args), x, y, w, 20)
  b.default.add(pic('button',0,0,w,20))
  b.hover.add(pic('button_hover',0,0,w,20))
  b.pressed.add(pic('button_hover',0,0,w,20).setColor(Color.hex('#bbbbbb')))
  b.add(text(label,0,5,w,10,'#ffffff').setAlign('center').setShadow())
  return b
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
  const root = new Page().setName('legacy_achievements').setSize(256,202)
  root.add(pic('window',0,0,256,202))
  root.add(text('成就',15,5,70), text(d.countText,140,5,98).setAlign('right'))
  const viewport = place(new Panel().setName('map_viewport').setClip(),16,17,224,155).setLayer(2)
  const xMover = place(new Panel().setName('map_x'),0,0,1,1).setOffset(d.panX.number,0)
  const yMover = place(new Panel().setName('map_y'),0,0,1,1).setOffset(0,d.panY.number)
  const canvas = place(new Draggable().setName('map_drag'),-224,-200,640,640)
  const graph = place(new Panel().setName('map_graph'),224,200,1,1)
  graph.add(pic('background',-224,-200,640,640))
  ACHIEVEMENTS.forEach((a,i) => { if(a.parent) connector(graph,a,d.statuses[i]) })
  ACHIEVEMENTS.forEach((a,i) => graph.add(node(a,d.statuses[i],d.selected,d.select)))
  canvas.add(graph); yMover.add(canvas); xMover.add(yMover); viewport.add(xMover); root.add(viewport)
  root.add(button('<',8,177,20,d.pan,24,0).setName('pan_left'),button('^',30,177,20,d.pan,0,24).setName('pan_up'),button('v',52,177,20,d.pan,0,-24).setName('pan_down'),button('>',74,177,20,d.pan,-24,0).setName('pan_right'))
  root.add(button('归位',98,177,38,d.home).setName('home'),button(d.revealLabel,138,177,42,d.toggleReveal).setName('reveal'))
  const close = place(new Close().setName('done'),184,177,64,20)
  close.default.add(pic('button',0,0,64,20));close.hover.add(pic('button_hover',0,0,64,20));close.pressed.add(pic('button_hover',0,0,64,20))
  close.add(text('完成',0,5,64,10,'#ffffff').setAlign('center').setShadow());root.add(close)
  // A touch/gamepad friendly detail card. The map itself retains the original geometry.
  root.add(place(new Button().onClick(d.dismiss).setName('detail_backdrop').setVisible(d.detailsOpen),16,17,224,155).setLayer(19))
  const detail = place(new Panel().setName('details').setVisible(d.detailsOpen),24,28,208,136).setLayer(20)
  detail.add(rect('#100b18',0,0,208,136),...border('#51366c',208,136))
  detail.add(place(new Image(d.detailIcon),10,10,20,20).setLayer(2))
  detail.add(text(d.detailTitle,38,10,160,20,'#ffffa0'),text(d.detailState,38,33,160,10,'#c8c8c8'))
  detail.add(text(d.detailDescription,10,51,188,32,'#d0d0d0'),text(d.detailParent,10,85,188,20,'#aaa5ad'))
  detail.add(button('上一项',8,110,56,d.step,-1),button('返回地图',70,110,68,d.dismiss),button('下一项',144,110,56,d.step,1))
  root.add(detail)
  const demo = place(new Panel().setName('demo_controls').setVisible(d.demo),0,208,256,24).setLayer(25)
  demo.add(button('演示：完成所选成就',0,0,136,d.demoGrant).setName('demo_grant'),button('重置演示',140,0,116,d.demoReset).setName('demo_reset'))
  root.add(demo)
  root.add(place(new Panel().setVisible(d.demo),0,-14,256,10).add(text('演示模式 · 示例存档',0,0,256,10,'#a9ad9f').setAlign('center')))
  return root
}

export default defineUI({
  id:'cui_ui:legacy_achievements',
  props:{earned:{type:String,default:encode(DEMO_IDS)},demo:{type:Boolean,default:true}},
  state(){return {demoEarned:encode(DEMO_IDS),selected:'buildWorkBench',panX:8,panY:72,detailsOpen:false,revealAll:false}},
  computed:{
    effectiveEarned(){return decodeEarned(this.demo?this.demoEarned:this.earned)},
    statuses(){return ACHIEVEMENTS.map(a=>nodeStatus(a,this.effectiveEarned,this.revealAll))},
    countText(){return `${this.effectiveEarned.size} / 34`},
    revealLabel(){return this.revealAll?'渐进':'全图'},
    detailIcon(){return {text:'',icon:ACHIEVEMENT_BY_ID[this.selected].icon}},
    detailTitle(){const a=ACHIEVEMENT_BY_ID[this.selected];return `${a.special?'§e':'§f'}${a.title}`},
    detailState(){const s=nodeStatus(ACHIEVEMENT_BY_ID[this.selected],this.effectiveEarned,true);return s==='done'?'§a已获得':s==='available'?'§e可解锁':'§7尚未解锁'},
    detailDescription(){return ACHIEVEMENT_BY_ID[this.selected].description},
    detailParent(){const a=ACHIEVEMENT_BY_ID[this.selected];return a.parent?`前置：${ACHIEVEMENT_BY_ID[a.parent].title}`:'起始成就 · 无前置条件'},
  },
  methods:{
    select(id){if(!ACHIEVEMENT_BY_ID[id])return;this.selected=id;this.detailsOpen=true},
    dismiss(){this.detailsOpen=false},
    pan(x,y){this.panX=Math.max(-190,Math.min(210,this.panX+x));this.panY=Math.max(-305,Math.min(210,this.panY+y));this.detailsOpen=false},
    home(){this.panX=8;this.panY=72;this.detailsOpen=false},
    toggleReveal(){this.revealAll=!this.revealAll;this.detailsOpen=false},
    step(direction){const i=ACHIEVEMENTS.findIndex(a=>a.id===this.selected);const a=ACHIEVEMENTS[(i+direction+ACHIEVEMENTS.length)%ACHIEVEMENTS.length];this.selected=a.id;this.panX=101-a.x*24;this.panY=66-a.y*24},
    demoGrant(){if(!this.demo)return;const a=ACHIEVEMENT_BY_ID[this.selected];const earned=this.effectiveEarned;if(a.parent&&!earned.has(a.parent))return;if(earned.has(a.id))return;earned.add(a.id);this.demoEarned=encode([...earned])},
    demoReset(){if(!this.demo)return;this.demoEarned=encode(DEMO_IDS);this.selected='buildWorkBench';this.detailsOpen=false;this.panX=8;this.panY=72;this.revealAll=false},
  },
  page:achievementPage,
})
