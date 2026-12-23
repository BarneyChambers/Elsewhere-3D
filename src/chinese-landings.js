import {at,bounds,dist,dot,normal,scale,sub} from './geo.js'
import {walkSurface} from './levels.js'
import {T} from './surfaces.js'
import {sweptEave} from './chinese-roofs.js'
import {lantern} from './chinese-streets.js'
import {landingPlan} from './chinese-banks.js'
import {buildRevetments} from './chinese-revetments.js'

const granite=0x706f6d,cap=0xaba79b,limestone=0x929087,wet=0x444848
const timber=0x573220,oil=0x392623,brass=0x966733,hemp=0xb18759
const sides=[-1,1]

// The stone faces, flight and two level platforms use one section.
// Ramp support follows the middle of each tread to within half a riser.
// The quay mask also keeps feet dry and hulls outside the coping.
function masonry(tile,plan,id){
  const {q,u,half,back,inner,front,high,low,start,end,steps}=plan
  const {bed,surface}=plan,m=tile.base,n=tile.near
  const floor=(name,l,r,a,b,y,h=y)=>{
    const p=[q(l,a),q(r,a),q(r,b),q(l,b)]
    const structure=y===h?{start:y}:{start:y,end:h,a:p[0],b:p[1]}
    tile.quays.push(walkSurface({id:id+'/'+name,p,box:bounds(p),structure}))
    if(y===h)m.flat(q((l+r)/2,(a+b)/2),u,y,r-l,b-a,limestone,T.ashlar,(r-l)/2.74,(b-a)/1.54)
  }
  const face=(a,b,h)=>{
    m.wall(a,b,bed,h-bed,granite,T.ashlar,dist(a,b)/2.46,(h-bed)/1.83)
    tile.solid(a,b,bed,h-bed-.083)
  }
  const edge=(l,r,h)=>{
    face(q(l,front),q(r,front),h)
    const band=Math.min(h-.152,surface+.209)
    m.wall(q(l,front+.017),q(r,front+.017),bed,band-bed,wet,T.stone,(r-l)/2.7,(band-bed)/1.36)
    m.panel(q((l+r)*.5,front+.023),u,h-.148,r-l,.146,cap,T.slab)
    n.flat(q((l+r)*.5,front-.087),u,h+.004,r-l,.24,cap,T.slab)
  }
  // The rear edge is flush with the approach. Only guard a high
  // retaining face where the dry bank falls away at one end.
  m.wall(q(-half,-back),q(half,-back),bed,high-bed,granite,T.ashlar)
  for(let i=0;i<12;i++){
    const x=half*(i/6-1),a=q(x,-back),b=q(x+half/6,-back)
    if(high-Math.max(tile.h(a),tile.h(b))>.43)tile.solid(a,b,bed,high-bed-.086)
  }
  face(q(-half,-back),q(-half,front),high)
  face(q(half,-back),q(half,inner),high)
  face(q(half,inner),q(half,front),low)
  if(!steps){
    floor('deck',-half,half,-back,front,high)
    edge(-half,half,high)
    return
  }
  floor('deck',-half,half,-back,inner,high)
  floor('head',-half,start,inner,front,high)
  floor('stairs',start,end,inner,front,high,low)
  floor('berth',end,half,inner,front,low)
  edge(-half,start,high)
  edge(end,half,low)
  face(q(start,inner),q(half,inner),high)
  const rise=(high-low)/steps,run=(end-start)/steps
  for(let i=0;i<steps;i++){
    const l=start+i*run,r=l+run,h=high-(i+.5)*rise
    const tint=i%3===0?cap:limestone
    m.flat(q((l+r)/2,(front+inner)/2),u,h,run,front-inner,tint,T.slab)
    m.wall(q(l,inner),q(l,front),h,i?rise:rise*.5,granite,T.slab)
    n.wall(q(l+.007,inner),q(l+.007,front),h+.013,.043,scale(cap,.862),T.slab)
    edge(l,r,h)
  }
  m.wall(q(end,inner),q(end,front),low,rise*.5,granite,T.slab)
  if(high-low>1.13)retainingWall(tile,plan)
  const z=inner-.072
  const span=half-start
  m.panel(q(start+span*.5,z),u,high+.128,span,.619,oil,T.screen,Math.round(span/.414),1)
  for(const h of [.053,.747])m.box(q(start+span*.5,z),high+h,span,.108,.138,timber,T.wood,u)
  const count=Math.ceil(span/1.98)
  for(let i=0;i<=count;i++){
    const pos=q(start+.078+(span-.156)*i/count,z)
    m.box(pos,high,.164,.953,.163,oil,T.wood,u)
    n.box(pos,high+.866,.187,.068,.183,brass,T.brass,u)
  }
  tile.solid(q(start,z),q(half,z),high,.951,null,.089)
  tile.solids.at(-1).fence=.951
  if(steps<6)return
  // A raking timber handrail leaves the last landing open to the river.
  const posts=Math.ceil(steps/5)
  let prev
  for(let i=0;i<=posts;i++){
    const x=start+(end-start)*i/posts,h=high-(high-low)*i/posts,p=q(x,front-.083)
    m.box(p,h-.148,.138,1.081,.139,oil,T.wood,u)
    if(prev){
      m.beam(at(prev.p,prev.h+.876),at(p,h+.876),.064,timber,T.wood,6)
      n.beam(at(prev.p,prev.h+.352),at(p,h+.352),.036,timber,T.wood,4)
      tile.solid(prev.p,p,h-.11,prev.h-h+1.043,null,.083)
    }
    prev={p,h}
  }
}

// Large corner stones return around the bank. Oak rubbing posts are
// strapped to the wall so boats meet timber before dressed granite.
function retainingWall(tile,{q,u,v,half,back,inner,front,high,low,start,end,bed}){
  const m=tile.base,n=tile.near,iron=0x403d35
  const corner=-half-.035,z=front+.043,height=high-low
  m.wall(q(corner,-back),q(corner,front),high-.159,.161,cap,T.slab)
  for(let i=0;i<Math.ceil(height/.319);i++){
    const size=i%2?.646:.418
    m.box(q(-half+size*.5-.04,front-size*.5+.048),high-.481-i*.319,size,.313,size,
      i%2?limestone:0x827f74,T.ashlar,u)
  }
  for(const border of [low+.171,high-.443]){
    m.box(q(corner,(front-back)*.5),border,.151,.127,front+back+.104,granite,T.slab,u)
    const r=start+(end-start)*(high-border-.132)/height
    m.box(q((r-half)*.5,z),border,r+half,.127,.122,limestone,T.slab,u)
    m.wall(q(start,inner+.026),q(half,inner+.026),border,.127,limestone,T.slab)
  }
  const count=Math.ceil((end+half)/2.27)
  for(let i=0;i<count;i++){
    const x=-half+.886+(end+half-1.592)*i/(count-1)
    const top=high-.212-Math.max(0,x-start)*height/(end-start),p=q(x,z+.057)
    m.box(p,bed,.227,top-bed,.164,timber,T.wood,u)
    const bands=top-low>.74?[top-.136,low+.18]:[top-.136]
    for(const h of bands){
      n.box(p,h,.244,.086,.192,iron,T.metal,u)
      n.beam(at(q(x,z+.134),h+.043),at(q(x,z+.179),h+.043),.023,brass,T.brass,5,.025,true)
    }
  }
  // A low ring on the return lets a mooring line stay below the steps.
  const base=low+.554,anchor=front-.779
  m.box(q(corner,anchor),base-.071,.218,.258,.281,iron,T.metal,v)
  let prev
  for(let i=0;i<=10;i++){
    const t=Math.PI*i/5,point=at(q(corner-.137,anchor+.135*Math.cos(t)),base-.098+.135*Math.sin(t))
    if(prev)n.beam(prev,point,.028,iron,T.metal,4)
    prev=point
  }
}

// Sheltered waiting bays stand on the dry upper platform. A steep
// flight keeps the outer strip clear for a barge to come alongside.
function shelter(tile,plan,seed){
  const {q,u,half,back,inner,high}=plan,m=tile.base,n=tile.near
  const roof=[0x434549,0x383b3e,0x504f4d][seed%3]
  const x=half-.162,centre=(inner-back)*.5,radius=(inner+back)*.5
  const beam=high+2.626,ridge=beam+.656
  for(const s of sides){
    const z=centre+s*(radius-.174)
    for(const i of sides){
      const p=q(i*x,z)
      m.box(p,high,.297,.344,.297,granite,T.ashlar,u)
      m.pole(p,high+.285,beam-high+.066,.118,timber,T.wood,7,.096)
      n.pole(p,high+.307,.092,.148,cap,T.slab,8)
      n.box(p,beam-.136,.314,.154,.282,oil,T.wood,u)
      n.beam(at(q(i*x,z),beam-.472),at(q(i*(x-.414),z),beam+.016),.068,oil,T.wood,4)
      tile.solid(p,p,high,beam-high+.35,null,.148)
    }
    m.box(q(0,z),beam,2*x+.39,.226,.193,oil,T.wood,u,true)
    n.panel(q(0,z),u,beam-.23,2*x,.238,timber,T.fret,Math.round(x/.142),1)
    const face={u,q:(a,d)=>q(a,centre+s*d),flare:.127,cover:T.greyTile}
    sweptEave(tile,face,0,half*2-.166,ridge,radius+.26,.265,roof,oil)
    const post=s*x
    m.wall(q(post,-back+.064),q(post,inner-.064),beam,.244,timber,T.wood)
    m.tri(at(q(post,-back+.064),beam+.241),at(q(post,centre),ridge),
      at(q(post,inner-.064),beam+.241),timber,T.wood,1.14,.26)
    lantern(tile,{q},s*(x-.384),inner-.207,beam-.591,.189,seed%2?0xd13b19:0xdb6427)
  }
  m.beam(at(q(-half,centre),ridge+.079),at(q(half,centre),ridge+.079),.097,roof,T.greyTile,6,.097,true)
}

function mooring(tile,plan){
  const {q,half,front,low,steps}=plan,m=tile.base,n=tile.near
  const p=q(half-.194,front-.179)
  m.pole(p,low-.038,.547,.112,oil,T.wood,7,.127)
  n.pole(p,low+.421,.071,.14,brass,T.metal,8)
  for(let j=0;j<3;j++)n.pole(p,low+.204+j*.043,.037,.137,hemp,T.cloth,8,.137,false)
  tile.solid(p,p,low,.522,null,.126)
  if(steps)return
  // A low rope along one side leaves an open berth beside the bollard.
  let last
  for(let i=0;i<3;i++){
    const x=-half+.191+i*(half-.54)*.5,z=front-.168,point=q(x,z)
    m.box(point,low-.116,.157,.971,.158,oil,T.wood,plan.u)
    n.box(point,low+.734,.173,.066,.174,brass,T.metal,plan.u)
    if(last){
      const span=(half-.54)*.5
      let prev=at(last,low+.68)
      for(let j=1;j<=5;j++){
        const t=j/5,next=at(q(x-span*(1-t),z),low+.68-.557*t*(1-t))
        m.beam(prev,next,.033,hemp,T.cloth,5)
        prev=next
      }
      tile.solid(last,point,low,.83,null,.086)
      tile.solids.at(-1).fence=.83
    }
    last=point
  }
}

// A low, lashed tea chest or a pair of nested bamboo baskets. Leave the
// full stair head, the toe and the surveyed landward entrance free.
function cargo(tile,plan,seed){
  const {q,half,high:y,inner,u,steps,back,entry}=plan
  if(steps&&(back<3||entry>half-2.05))return
  const m=tile.base,n=tile.near
  const x=half-1.108,z=inner-.62,p=q(x,z)
  if(seed%2){
    m.box(p,y,1.056,.708,.734,0xae7846,T.boards,u)
    for(const sign of sides){
      const pos=x+sign*.348
      n.box(q(pos,z),y+.015,.051,.701,.759,oil,T.wood,u)
      for(const h of [.044,.576])n.box(q(x,z+sign*.372),y+h,1.09,.074,.038,0x825332,T.wood,u)
    }
    n.box(p,y+.72,1.152,.062,.817,0x7d4d2c,T.wood,u)
    const face=dot(normal(u),plan.v)>0?1:-1
    n.panel(q(x,z+.398),u,y+.211,.33,.206,0xd4bd92,T.limewash)
    tile.label?.(q(x,z+.403),u,y+.29,.294,.107,'茶叶',0xe0cda1,face,{ink:0x7c3122})
    n.panel(q(x,z+.403),u,y+.222,.285,.061,0xd4bd92,T.paper,1,.463,0,.18)
    tile.obstacle(p,u,1.152,.817,y,.782)
  }else{
    for(const s of sides){
      const p=q(x+s*.323,z+s*.064),h=s===1?.683:.514
      m.pole(p,y,h,.223,0xb87d43,T.boards,9,.294)
      for(const b of [.18,.76,1]){
        const r=.24+b*.07
        n.pole(p,y+b*h-.034,.046,r,b===1?hemp:oil,T.wood,9,r,false)
      }
      n.pole(p,y+h,.014,.282,0xce9d60,T.wood,9)
      tile.solid(p,p,y,h,null,.294)
    }
  }
}

export function buildLandings(tile){
  const built=[],bank=tile.quayBridges&&buildRevetments(tile)
  for(const site of (tile.landingSites||[]).sort((a,b)=>a.distance-b.distance||(a.id<b.id?-1:1))){
    const plan=landingPlan(tile,site,built)
    if(!plan)continue
    const {seed}=site
    built.push(plan)
    const {q,half,back,front}=plan
    ;(tile.quayFootprints??=[]).push({kind:'area',p:[q(-half,-back),q(half,-back),q(half,front),q(-half,front)]})
    masonry(tile,plan,site.id+'/landing')
    if(plan.covered)shelter(tile,plan,seed)
    mooring(tile,plan)
    cargo(tile,plan,seed)
  }
  return (point,r)=>bank?.(point,r)||built.some(({p,u,v,half,back,front})=>{
    const d=sub(point,p),z=dot(d,v)
    return Math.abs(dot(d,u))<half+r&&z>-back-r&&z<front+r
  })
}
