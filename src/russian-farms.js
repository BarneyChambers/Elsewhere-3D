import {at,hash,scale} from './geo.js'
import {T} from './surfaces.js'
import {postNotice} from './municipal-notices.js'
import {timberOpening} from './russian-casings.js'
import {russianNotice} from './russian-notices.js'
import {farmRoof} from './russian-farm-roofs.js'
import {farmPorch} from './russian-farm-porches.js'

const titles={
  gambrel:'СЕНОВАЛ',oast:'ХМЕЛЕСУШИЛКА',dairy:'МОЛОЧНАЯ ФЕРМА',elevator:'ЭЛЕВАТОР',
  stable:'КОНЮШНЯ',press:'СОКОВЫЙ ЦЕХ',mill:'МЕЛЬНИЦА',honey:'ПАСЕКА',
  nursery:'ПИТОМНИК',smokehouse:'КОПТИЛЬНЯ','seed-bank':'СЕМЕННОЙ ФОНД',
  'solar-power':'СОЛНЕЧНАЯ СТАНЦИЯ','wind-power':'ВЕТРОСТАНЦИЯ',
  'weather-station':'МЕТЕОСТАНЦИЯ',sawmill:'ЛЕСОПИЛКА'
}
const stores={sawmill:'СКЛАД ДРЕВЕСИНЫ','weather-station':'СКЛАД ПРИБОРОВ'}
const paints=[0x236857,0x2f5877,0x396a76,0x794333]
const pitches=[0x456550,0x555f67,0x774433,0x48656f]
const planks=[0x926440,0xa2794f,0x835b42,0x83624b]
const pale=0xe7dabe

function finish(f,city,model){
  // Neighbours on the same farm share a paint pot and roof metal.
  const seed=hash(f.id.slice(0,f.id.lastIndexOf('/')),city.key)
  const kind=model.id||model.storageFor,house=model.house,field=model.field
  const title=model.id?titles[kind]:stores[kind]
  const technical=field&&kind!=='sawmill'||kind==='elevator'||kind==='dairy'
  const brick=['oast','smokehouse','press'].includes(kind)
  const timber=planks[seed%4]
  const roof=pitches[(seed>>>3)%4]
  const trim=technical?kind==='dairy'?0x3d7267:0x326386:paints[(seed>>>7)%4]
  const c=technical?0xc1bfae:brick?0x995844:house?scale(timber,1.22):timber
  const tex=technical?kind==='dairy'?T.limewash:T.precast:brick?T.brick:house?T.siding:T.boards
  return {kind,house,field,technical,title,seed,trim,roof,c,tex,
    gable:technical?0x8b9fa3:scale(timber,.881),edge:pale,ink:scale(trim,.691)}
}

function windows(tile,w,t){
  const {q,u,windows}=w,m=tile.base,n=tile.near
  if(t.house){
    const wood={pale,paint:t.trim,pattern:t.seed%3}
    const side={...w,gap:.81}
    for(const o of windows)timberOpening(tile,side,wood,o,t.seed)
    return
  }
  for(const {x,w:width,h,base} of windows){
    const head=base+h
    m.box(q(x,.079),base-.113,width+.276,.118,.208,t.trim,T.slab,u,true)
    m.box(q(x,.071),head+.014,width+.236,.146,.179,t.edge,t.technical?T.metal:T.woodwork,u,true)
    for(const s of [-1,1]){
      const edge=x+s*(width/2+.082)
      m.panel(q(edge,.152),u,base-.024,.118,h+.046,t.edge,T.woodwork)
      n.panel(q(edge,.163),u,base+.036,.052,h-.057,t.trim,T.enamel)
    }
    n.panel(q(x,.17),u,head+.047,width+.147,.044,t.trim,T.metal)
  }
}

function farmFront(tile,f,hall,w,name,door){
  const {q,u,len,front,y,top,mid,dw,cols,windows:cuts}=w
  const t=hall.exterior.paint,m=tile.base,n=tile.near
  const poles=[]
  const skin=t.technical?T.metal:T.woodwork
  const band=(l,r,z,b,h,d,c,tex)=>m.box(q((l+r)/2,z),b,r-l,h,d,c,tex,u)
  const sides=front?[[0,mid-dw*.5-.058],[mid+dw*.5+.058,len]]:[[0,len]]
  for(const [l,r] of sides){
    if(r<=l)continue
    band(l,r,.027,y-.112,.512,.122,t.technical?t.trim:0x645c50,t.technical?T.limewash:T.ashlar)
    band(l,r,.067,y+.397,.089,.209,t.technical?0x8e9786:t.gable,T.slab)
  }
  band(-.098,len+.098,.072,top-.186,.182,.207,t.trim,skin)
  band(-.139,len+.139,.144,top-.049,.091,.17,t.edge,T.seam)
  if(t.technical)band(.052,len-.052,.04,top-.389,.176,.133,t.trim,T.enamel)
  for(let i=0;i<=cols;i++){
    const end=i===0||i===cols
    if(!end&&(t.house||i%2))continue
    const x=i===0?.151:i===cols?len-.151:i*len/cols
    if(front&&Math.abs(x-mid)<dw*.5+.775)continue
    if(cuts.some(o=>Math.abs(x-o.x)<o.w*.5+.267))continue
    const width=end?.264:.167
    poles.push([x-width*.5,x+width*.5])
    m.box(q(x,.073),y+.026,width,top-y-.057,.21,t.technical||t.house?t.trim:t.edge,skin,u)
    n.panel(q(x,.187),u,y+.52,width*.5,top-y-.784,t.technical||t.house?t.edge:t.gable,skin)
    if(!t.house&&!t.technical&&!end){
      for(const s of [-1,1]){
        const a=x+s*.588
        if(cuts.some(o=>Math.abs(a-o.x)<o.w*.5+.089&&o.base+o.h>top-.748))continue
        m.beam(at(q(x,.122),top-.796),at(q(a,.122),top-.133),.069,t.edge,T.wood,4)
      }
    }
  }
  windows(tile,w,t)
  if(!front)return
  if(hall.exterior.noticeRequested){
    const holes=[...cuts.filter(o=>!o.level),{x:mid,w:dw,door:true}]
    postNotice(tile,russianNotice,q,u,w.flip,y,mid,dw,{len,holes},poles)
  }
  farmPorch(tile,w,t,door)
}

export function russianFarm(f,city,model){
  const paint=finish(f,city,model)
  if(!paint.title)return
  const {c,tex,trim}=paint
  const site={paint,finish:{c,tex,trim},front:farmFront,roof:(k,m)=>farmRoof(k,m,paint)}
  // Wait for the window cuts before pinning a notice beside a door.
  site.notice=()=>{site.noticeRequested=true}
  return site
}
