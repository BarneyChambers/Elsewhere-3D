import {at,clamp,dot,scale} from './geo.js'
import {T} from './surfaces.js'
import {storeType} from './regional-signs.js'

// Gabled roofs keep their original tiled silhouette. On a flat roof,
// carry the pilasters up through a cut profile above the top cornice.
const parapets={
  arch:[[-1,.12],[-.66,.12],[-.66,.406],[-.483,.406],[-.324,.695],[-.16,.87],[0,.925],[.16,.87],[.324,.695],[.483,.406],[.66,.406],[.66,.12],[1,.12]],
  gallery:[[-1,.187],[-.705,.187],[-.705,.595],[-.374,.595],[0,.973],[.374,.595],[.705,.595],[.705,.187],[1,.187]],
  streamline:[[-1,.112],[-.74,.112],[-.74,.3],[-.54,.3],[-.54,.581],[-.28,.581],[-.28,1],[.28,1],[.28,.581],[.54,.581],[.54,.3],[.74,.3],[.74,.112],[1,.112]]
}

export function shopParapet(a,w,face){
  const points=parapets[a.arcade]
  if(!points||w.pitched||w.gap<.358||w.len<4.51||w.levels<2)return
  const {len,q,top}=w
  const h=Math.min(1.56,len*.127)+a.pattern.crown*.044
  const point=(i,d,bottom=false)=>at(q(len*.5+(len*.5-.127)*points[i][0],d),top+(bottom?-.133:h*points[i][1]))
  for(let i=1;i<points.length;i++){
    if(points[i-1][0]!==points[i][0]){
      face(point(i-1,.253,true),point(i,.253,true),point(i,.253),point(i-1,.253),a.trim,T.plaster)
      face(point(i-1,.037),point(i,.037),point(i,.037,true),point(i-1,.037,true),a.c,T.plaster)
    }
    face(point(i-1,.032),point(i-1,.262),point(i,.262),point(i,.032),a.ink,T.ceramic)
  }
  return h
}

function crest(tile,a,w){
  const {q,len,top,u}=w,m=tile.base,n=tile.near
  const h=shopParapet(a,w,(...args)=>m.quad(...args))
  if(!h){
    // Only infill a true gable. Leave hips, transverse ridges and the
    // valleys of multi-wing roofs alone.
    const roof=w.roof
    if(!roof||!roof.rise||roof.inset||roof.parts||!roof.u||Math.abs(dot(roof.u,u))>.06)return
    const rise=roof.rise
    if(rise<.84||Math.abs(len-roof.depth)>.06)return
    const end=(x,y)=>at(q(x,.106),top+y)
    const center=len*.5
    for(const side of [-1,1]){
      m.beam(end(center+side*(center-.237),-.077),end(center,rise-.143),.052,a.ink,T.wood,4)
      n.beam(end(center+side*center*.55,.029),end(center,rise*.613),.03,a.ink,T.wood,4)
    }
    const width=Math.min(len*.226,1.824)
    const base=top+rise*.19
    m.panel(q(center,.072),u,base,width,rise*.22,a.ink,T.louver,2,1)
    n.box(q(center,.142),base-.067,width+.137,.084,.232,a.trim,T.dressedStone,u,true)
    return
  }
  const x=len*.5
  if(a.arcade==='streamline'){
    for(const dir of [-1,0,1]){
      const width=h*.091
      m.box(q(x+dir*width*1.71,.265),top-.305,width,h+(.42-.131*Math.abs(dir)),.138,a.ink,T.ceramic,u,true)
    }
  }else{
    const r=h*.206
    // An octagonal glazed ceramic ventilation grille under the cap.
    const p=(i,R,z)=>at(q(x+Math.sin(i*Math.PI/4)*R,z),top+h*.384+Math.cos(i*Math.PI/4)*R)
    for(let i=1;i<=8;i++)n.quad(p(i-1,r,.284),p(i,r,.284),p(i,r*.773,.291),p(i-1,r*.773,.291),a.ink,T.ceramic)
    n.panel(q(x,.268),u,top+h*.384-r*.721,r*1.442,r*1.442,a.ink,T.fret,2,2)
    n.box(q(x,.262),top+h*.069,len*.366,.073,.103,a.ink,T.ceramic,u)
  }
}

function sash(tile,a,w,cut){
  const {q,u,len,cols}=w,{x,base,w:width,h,k}=cut
  const n=tile.near
  const left=x-width*.5,end=base+h
  const rail=a.arcade==='streamline'
  const lintel=rail?a.ink:a.trim
  const sep=len/cols-width,span=width+Math.min(.342,sep*.459)
  tile.base.panel(q(x,.296),u,base-.124,span,.107,lintel,T.ashlar,span*.586,.093)
  n.flat(q(x,.155),u,base-.019,span,.278,a.trim,T.ashlar,span*.486,.24)
  n.box(q(x,.137),end+.02,span,.142,.236,lintel,T.plaster,u,true)
  for(const d of [-1,1]){
    const side=x+d*(width*.5+.058)
    n.panel(q(side,.159),u,base-.039,.093,h+.095,a.ink,T.woodwork)
    n.wall(q(side-d*.046,.041),q(side-d*.046,.16),base,h,a.ink,T.woodwork)
  }
  if(a.arcade==='arch'||a.arcade==='gallery'){
    // Make a fan of coloured panes above the opening. The working glass
    // and all the space between its jambs stay clear after it breaks.
    const y=end+.163,r=Math.min(.348,base+w.dy-y-.218)
    if(r<.114)return
    const point=(i,t,z)=>at(q(left+i*width/6,z),y+t*r*Math.sin(i*Math.PI/6))
    const glass=[0x496880,0xd6af5a,0x326f67,0x884439]
    for(let i=1;i<=6;i++){
      const c=glass[(i+k+a.variant)%4]
      n.quad(point(i-1,0,.138),point(i,0,.138),point(i,1,.138),point(i-1,1,.138),c,T.frosted)
      n.quad(point(i-1,1,.158),point(i,1,.158),point(i,1.17,.158),point(i-1,1.17,.158),a.ink,T.wood)
    }
  }else if(rail)n.panel(q(x,.257),u,end+.064,span,.036,0xc5a670,T.brass)
}

function gallery(tile,a,w,plan){
  const {len,q,u,dy,y}=w,m=tile.base,n=tile.near
  const {d,bays,step,deck}=plan
  const h=y+dy+.729
  if(h-deck<.501||d<1.162)return
  for(let i=0;i<bays;i++){
    const x=.188+i*step
    const start=deck+.376
    m.box(q(x+step*.5,d-.123),h,step,.074,.173,a.ink,T.wood,u,true)
    n.panel(q(x+step*.5,d-.113),u,start,step-.074,h-start,a.ink,T.iron,Math.round(step/.992),1)
    for(const v of [x,x+step*.5]){
      m.box(q(v,d-.125),deck,.096,h-deck+.102,.106,a.ink,T.metal,u)
    }
  }
  m.box(q(len-.188,d-.125),deck,.096,h-deck+.102,.106,a.ink,T.metal,u)
  for(const x of [.188,len-.188]){
    n.wall(q(x,.067),q(x,d-.111),deck+.13,h-deck-.13,a.ink,T.iron,2,1)
    n.box(q(x,d*.5),h,.102,.066,d-.128,a.ink,T.metal,u,true)
  }
}

function blade(tile,a,w,plan){
  const {len,q,u,out,flip,dy,top,y,cols}=w
  if(len<6.48||w.levels<2||cols<2||a.seed%5===0)return
  const text=storeType('zh',w.type,a.seed)
  const x=a.pattern.entrance%2?len-.133:.133
  const start=y+dy+1.006,h=Math.min(top-.261-start,3.922,.566*text.length+.344)
  const span=clamp(h/(text.length+.079),.476,.758)
  const depth=Math.min(plan.d-.179,1.142,w.gap-span*.5-.082)
  if(h<1.038||depth<span*.5+.126)return
  const colour=[0x9a2018,0x173b38,0x80364b,0x194569][a.pattern.entrance]
  const m=tile.base
  m.box(q(x,depth),start,.152,h,span,colour,T.enamel,u,true)
  for(const s of [-1,1]){
    const height=start+(s<0?.035:h-.109)
    m.box(q(x,(depth+span*.5+.061)*.5),height,.181,.075,depth+span*.5+.061,a.ink,T.metal,u,true)
    tile.label(q(x+s*.083,depth),out,start+.138,span-.054,h-.276,text,colour,-flip*s,
      {vertical:true,ink:0xffebbb,glow:true})
  }
}

export function arcadeUpper(tile,a,w,plan){
  const {q,u,len,dy,y,top,levels,cols}=w
  if(w.gap<.352)return
  const m=tile.base
  const street=w.front||w.plaza
  const projected=street&&w.open
  const rib=a.arcade==='streamline'
  if(levels>1){
    const bottom=y+dy+(plan?.389:-.172)
    const height=top-bottom-.093
    for(let i=0;i<=cols;i++){
      if(i&&i<cols&&!projected)continue
      const edge=i===0||i===cols
      const x=clamp(i*len/cols,.104,len-.104)
      const span=edge?.191:rib?.249:.154
      const d=rib&&projected?.423:.203
      m.box(q(x,d*.5),bottom,span,height,d,a.trim,T.plaster,u,true)
      if(projected)tile.near.panel(q(x,d+.004),u,bottom+.048,span*.433,height-.148,a.ink,rib?T.ceramic:T.wood)
    }
    for(let j=2;j<levels;j++){
      const z=y+j*dy
      m.box(q(len*.5,.117),z-.109,len-.086,.168,.23,a.trim,T.slab,u,true)
      if(rib&&projected){
        m.box(q(len*.5,.279),z-.22,len-.114,.134,.55,a.trim,T.plaster,u,true)
        m.panel(q(len*.5,.56),u,z-.182,len-.12,.037,a.ink,T.enamel)
      }else if(projected&&a.arcade==='beam'){
        // Vented spandrels below the cantilevered upper floor.
        m.panel(q(len*.5,.241),u,z+.099,len-.22,.209,scale(a.ink,1.563),T.fret,Math.round(len/.385),1)
      }
    }
    if(projected)for(const cut of w.windows)if(cut.level)sash(tile,a,w,cut)
  }
  m.box(q(len*.5,.152),top-.263,len-.025,.183,.304,a.trim,T.plaster,u,true)
  m.panel(q(len*.5,.305),u,top-.172,len-.018,.044,a.ink,T.ceramic)
  if(w.front)crest(tile,a,w)
  if(!plan)return
  if(levels>1&&plan.deep)gallery(tile,a,w,plan)
  blade(tile,a,w,plan)
}
