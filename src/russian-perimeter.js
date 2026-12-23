import {scale} from './geo.js'
import {T} from './surfaces.js'
import {streetOrder,streetAttic} from './russian-attics.js'
import {streetTurrets} from './russian-turrets.js'
import {streetPortal} from './russian-passages.js'
import {ironBays,ironBasket,stoneWindows} from './russian-windows.js'
import {solidRuns,timberWall} from './russian-timber.js'
import {tradeBlade} from './russian-signs.js'
import {streetSigns} from './regional-signs.js'
import {estateRow,lowRoofEdge} from './russian-row-roofs.js'

// A granite plinth steps around the entrance and the moving garage leaf.
// The lower course terminates in a solid return at every break.
function plinth(tile,w,t){
  const {q,u,y}=w,m=tile.base,n=tile.near
  if(w.dock||w.front&&w.store||['piers','posts'].includes(w.fabric?.foundation))return
  for(const [l,r] of solidRuns(w,false)){
    const mid=(l+r)*.5,span=r-l
    m.panel(q(mid,.163),u,y-.141,span,.644,t.base,T.ashlar,span*.527,.498)
    for(const x of [l,r])m.wall(q(x,.01),q(x,.163),y-.141,.644,t.base,T.slab)
    m.panel(q(mid,.187),u,y+.498,span,.089,t.trim,T.slab)
    m.flat(q(mid,.094),u,y+.587,span,.186,t.trim,T.slab)
    if(span>3.579){
      const x=l+.766
      n.panel(q(x,.179),u,y+.114,.771,.307,scale(t.base,.59),T.slab)
      n.panel(q(x,.186),u,y+.137,.698,.255,t.iron,T.louver)
    }
  }
}

// A small enamel plate identifies the actual street. Keep the threshold
// lamp, number and letter slot on the opposite side of the door.
function plate(tile,w,runs){
  const {q,u,mid,dw,flip,y}=w
  const street=w.door?.tags?.['addr:street']
  if(!street||!tile.label)return
  const text=street.toUpperCase(),span=Math.max(1.04,Math.min(1.92,text.length*.083))
  for(const [l,r] of runs){
    const right=Math.min(r-.155,mid-dw*.5-.292)
    const width=Math.min(right-l-.21,span)
    if(width<Math.max(.856,text.length*.049))continue
    const x=right-width*.5
    tile.near.box(q(x,.088),y+1.712,width+.061,.348,.102,0xe8e8df,T.enamel,u,true)
    tile.label(q(x,.151),u,y+1.733,width,.306,text,0x21456a,flip,{ink:0xf4f1e5})
    return
  }
}

function ground(tile,a,w,t){
  const {q,u,y,dy,front,store}=w
  if(w.dock)return
  const n=tile.near,runs=solidRuns(w,true)
  if(front&&!store)plate(tile,w,runs)
  if(front&&store){
    for(const o of w.windows){
      if(!o.retail)continue
      for(const s of [-1,1]){
        const x=o.x+s*(o.w*.5+.073)
        n.panel(q(x,.159),u,y+.028,.128,2.334,t.iron,T.woodwork)
        n.panel(q(x,.173),u,y+.331,.036,1.936,0xb89967,T.brass)
      }
    }
  }else if(!t.plain&&(front||w.plaza)){
    // The rusticated base stops at each reveal. Keep it behind the
    // rainwater goods and continue its joints through adjacent piers.
    const colour=scale(a.c,t.brick?.823:.897)
    for(const [l,r] of runs)if(r-l>.233){
      n.wall(q(l,.053),q(r,.053),y+.577,dy-.793,colour,T.ashlar,(r-l)*.362,1.297,l*.362)
      n.panel(q((l+r)*.5,.062),u,y+2.374,r-l,.103,t.trim,T.slab)
    }
  }
}

function pilasters(tile,a,w,t){
  const {q,u,len,y,dy,cols,levels,top,front}=w
  if(levels<2)return
  const m=tile.base,n=tile.near
  const step=len/cols,span=Math.min(.323,step*.5-1.021)
  const low=y+dy+(front&&w.store?.299:.092)
  const high=top-.309
  if(span<.17||high-low<.64)return
  const accent=t.plain?scale(a.c,.752):t.trim
  for(let i=0;i<=cols;i++){
    const end=i===0||i===cols
    if(!end&&(!front||t.plain||cols<4||i!==1&&i!==cols-1))continue
    const x=end?(i?len-span*.5:span*.5):step*i
    const rise=high-low
    m.panel(q(x,.113),u,low,span,rise,accent,end?T.quoin:T.plaster,1,Math.ceil(rise/.687))
    if(!front)continue
    for(const s of [-1,1]){
      const side=x+s*span*.5
      n.wall(q(side,.005),q(side,.113),low,rise,t.shadow,T.slab)
      if(!end)n.panel(q(x+s*.069,.125),u,low+.206,.028,rise-.495,t.shadow,T.slab)
    }
    for(const b of [low,high-.189]){
      n.panel(q(x,.177),u,b,span+.104,.184,t.trim,T.slab)
      n.flat(q(x,.092),u,b,span+.104,.168,t.shadow,T.slab)
    }
  }
}

function cornice(tile,a,w,t){
  const {q,u,top,len,y,dy,levels,front,store}=w
  const m=tile.base,n=tile.near
  const d=Math.min(.394,w.gap*.445),mid=len*.5
  for(let j=1;j<levels;j++){
    if(j>1&&(t.plain||j!==levels-1))continue
    const b=y+dy*j+(front&&store&&j===1?.198:-.098)
    m.panel(q(mid,.142),u,b,len,.163,t.trim,T.slab,len*.43,.094)
    m.flat(q(mid,.071),u,b,len,.142,t.shadow,T.slab)
    n.panel(q(mid,.149),u,b-.057,len,.057,t.base,T.slab)
  }
  if(levels===1&&front&&store)return
  m.panel(q(mid,d),u,top-.211,len,.142,t.trim,T.slab,len*.51,.106)
  m.flat(q(mid,d*.5),u,top-.211,len,d,t.shadow,T.slab)
  m.flat(q(mid,d*.5),u,top-.069,len,d,a.roof,T.seam)
  m.panel(q(mid,d*.753),u,top-.326,len,.116,t.trim,T.slab)
  if(!t.plain&&front&&w.open){
    const count=Math.ceil(len/.379),step=len/count
    for(let i=0;i<count;i++)
      n.panel(q((i+.5)*step,d-.019),u,top-.352,step*.594,.147,t.trim,T.slab)
    n.panel(q(mid,.144),u,top-.384,len,.058,t.shadow,T.slab)
  }
}

export function perimeterWall(tile,f,a,w){
  if(w.gap<.315)return
  const t=streetOrder(a,w.fabric)
  if(t.wood)return timberWall(tile,f,a,w)
  plinth(tile,w,t)
  ground(tile,a,w,t)
  pilasters(tile,a,w,t)
  cornice(tile,a,w,t)
  if(estateRow(a.quarter))lowRoofEdge(tile,a,w)
  else{
    streetAttic(tile,a,w,t)
    streetTurrets(tile,a,w,t)
  }
  if(w.open&&!w.dock){
    stoneWindows(tile,w,t)
    for(const bay of ironBays(a,w,t))ironBasket(tile,w,t,bay)
  }
  if(w.front&&!w.dock){
    if(w.store)tradeBlade(tile,a,w)
    else streetPortal(tile,w,t)
  }else if(w.store&&w.plaza)streetSigns(tile,a,w)
}
