import {at,clamp,scale} from './geo.js'
import {T} from './surfaces.js'
import {dryingRack,condenser} from './balcony-fittings.js'
import {chineseGate,lantern} from './chinese-streets.js'
import {sweptEave} from './chinese-roofs.js'
import {bankFront} from './chinese-banks.js'

const stone=0x656462,slab=0x89847b
const lamps=[0xcb3a19,0xe49946,0xac2919,0xde561f]
const sides=[-1,1]

// Lay the first course in the gaps left by real shutters and doors.
// Carry a blocked post from the lintel instead of across the entrance.
function frame(tile,a,w,modern){
  const {q,u,y,top,dy,len,cols,holes}=w,m=tile.base,n=tile.near
  const {ink,trim}=a
  let start=.014
  const base=end=>{
    if(end>start+.024){
      m.wall(q(start,.089),q(end,.089),y-.361,.756,stone,T.ashlar,(end-start)/2.7,.293,start/2.7)
      n.wall(q(start,.109),q(end,.109),y+.313,.083,slab,T.slab)
    }
  }
  const cuts=holes.filter(h=>h.door||h.b<.401).sort((a,b)=>a.x-b.x)
  for(const cut of cuts){
    base(cut.x-cut.w*.5)
    start=cut.x+cut.w*.5
  }
  base(len-.014)
  for(let i=0;i<=cols;i++){
    const end=i===0||i===cols
    if(!end&&(!w.open||modern||!w.front&&!w.river&&i%2))continue
    const x=clamp(len*i/cols,.108,len-.108)
    const raised=cuts.some(c=>Math.abs(x-c.x)<c.w*.5+.177)||
      w.front&&Math.abs(x-w.mid-w.dw*.5-.42)<.342
    const h=y+(raised?dy+.053:.12)
    if(top-h<.49)continue
    const thick=end?.191:.141
    m.panel(q(x,.14),u,h,thick,top-h,modern?slab:ink,modern?T.slab:T.wood,.08,(top-h)/2.48)
    if(!w.open)continue
    for(const s of sides){
      const edge=x+s*thick*.5
      n.wall(q(edge,.011),q(edge,.14),h,top-h,modern?stone:trim,modern?T.slab:T.wood)
    }
    if(!raised)n.panel(q(x,.148),u,y-.081,thick+.022,.648,stone,T.ashlar)
  }
  for(let j=1;j<w.levels;j++){
    const level=y+j*dy
    m.panel(q(len*.5,.151),u,level-.151,len,.206,modern?slab:ink,modern?T.slab:T.wood,len/2,.126)
    if(w.open&&!modern&&a.quay==='timber'){
      n.panel(q(len*.5,.048),u,level+.055,len,.416,trim,T.boards,len/2,.213)
    }
  }
}

function casement(tile,a,w,o,modern){
  const {x,w:width,h,base,level,k,retail}=o
  const {q,u,len,cols,top}=w,{ink,trim,pattern,seed}=a
  const n=tile.near,show=w.river||w.front||w.plaza
  const m=show?tile.base:n,gap=(len/cols-width)*.5
  const span=width+Math.min(.31,gap*1.22),head=base+h
  const clear=Math.min(top,w.y+(level+1)*w.dy)-head
  const mat=modern?T.slab:T.wood
  if(clear>.126)m.panel(q(x,.155),u,head+.009,span,.104,modern?stone:ink,mat)
  if(retail)return
  m.panel(q(x,.192),u,base-.151,span,.132,modern?slab:ink,mat)
  n.flat(q(x,.112),u,base-.019,span,.16,modern?slab:trim,mat)
  if(!show||level>4)return
  const salt=(seed+5*k+level*13)>>>0
  if(modern){
    if(level&&salt%7===2&&w.gap>.78)condenser(tile,w,x,base-.715,salt)
    return
  }
  for(const s of sides)n.panel(q(x+s*(width*.5+.071),.153),u,base-.031,.114,h+.069,ink,T.wood)
  if(clear>.369)n.panel(q(x,.121),u,head+.114,span-.047,Math.min(.273,clear-.142),
    trim,pattern.windows%2?T.fret:T.screen,Math.ceil(width/.256),1)
  // Hinged panels sit to either side of the cut. The opening remains
  // completely empty after the game removes a pane.
  if(gap>.481&&(level||!w.front)&&salt%5<2){
    for(const s of sides){
      const l=q(x+s*(width*.5+.122),.117),r=q(x+s*(width*.5+Math.min(gap-.117,.521)),.32)
      n.wall(l,r,base,h,trim,T.louver)
      for(const t of [.113,h-.183])n.wall(l,r,base+t,.061,ink,T.wood)
    }
  }else if(level)n.panel(q(x,.107),u,base-.433,width,.262,ink,T.screen,Math.round(width/.285),1)
}

// Open galleries face the canal even when the street door is on the
// opposite side. Tie every post to a pier in the upper window grid.
function gallery(tile,a,w,level,depth,modern){
  const {len,cols,q,u,y,dy,top,river}=w,{seed,pattern,ink,trim}=a,m=tile.base,n=tile.near
  const step=len/cols
  const count=river||cols<3?cols:Math.ceil(cols*(pattern.balcony%3===2?.6:.86))
  const left=pattern.balcony%2?0:cols-count
  const width=count*step-.253,x=(left+count*.5)*step
  const d=depth-.222,base=y+dy*level
  const cap=level===w.levels-1?top-depth*.242-.163:base+dy-.127
  const timber=modern?stone:ink,mat=modern?T.slab:T.wood
  const railing=modern?T.iron:pattern.balcony%2?T.fret:T.screen
  const high=modern?.887:.706+.041*(pattern.columns%3)
  const edge=d-.081
  m.box(q(x,d*.5),base-.112,width,.138,d,timber,mat,u,true)
  m.panel(q(x,edge),u,base+.064,width,high,trim,railing,Math.round(width/(modern?.151:.416)),1)
  m.panel(q(x,d-.033),u,base+high,width,.093,timber,mat)
  m.panel(q(x,edge),u,cap-.137,width,.166,timber,mat,width/2.52,.139)
  if(!modern)n.panel(q(x,edge-.026),u,cap-.369,width,.235,trim,T.screen,Math.ceil(width/.315),1)
  for(const s of sides){
    const end=x+s*(width*.5-.05)
    m.wall(q(end,.069),q(end,edge),base+.061,high,trim,railing,Math.ceil(d/.347),1)
    n.wall(q(end,.06),q(end,edge),base+high,.084,timber,mat)
  }
  for(let i=0;i<=count;i++){
    const pos=clamp((i+left)*step,x-width*.5+.062,x+width*.5-.062)
    m.panel(q(pos,d+.003),u,base+.026,.119,cap-base,timber,mat,.061,1.16)
    for(const s of sides)n.wall(q(pos+s*.059,d-.124),q(pos+s*.059,d+.003),base+.026,cap-base,timber,mat)
    if(!modern){
      n.panel(q(pos,d+.019),u,cap-.284,.254,.123,trim,T.wood)
      n.panel(q(pos,d+.026),u,cap-.166,.368,.091,trim,T.wood)
    }
  }
  const salt=(seed+level*7)>>>0
  if(river&&level===1){
    const r=.18,dz=d+.069
    for(const s of sides){
      const post=x+s*(width*.5-.33)
      n.beam(at(q(post,d-.166),cap-.109),at(q(post,dz+.095),cap-.109),.031,ink,T.wood,4)
      lantern(tile,w,post,dz,cap-.109-3.08*r,r,lamps[seed%4])
    }
  }
  if(salt%4===1&&a.quay!=='brick'){
    dryingRack(tile,w,x,base+.026,Math.min(step-.247,width-.7),d+.1,salt)
  }else if(!modern&&count>1&&salt%3){
    // A woven roll and its weighted hem sit under the lintel of a
    // single outer bay. Its neighbours still frame the open sky.
    const pos=step*(left+.5+salt%count),h=.372+.112*(salt%4)
    const color=[0xb28757,0x91704d,0xb49a66][(seed>>>4)%3]
    n.panel(q(pos,edge+.016),u,cap-.136-h,step-.43,h,color,T.louver)
    n.panel(q(pos,edge+.027),u,cap-.163-h,step-.38,.052,ink,T.wood)
  }
}

export function quayWall(tile,f,a,w){
  if(w.gap<.168)return
  const {q,u,y,top,len,levels,dy,front,store,open,gap}=w
  const {ink,roof,pattern}=a,modern=a.quay==='walkup',m=tile.base
  const bank=bankFront(tile,w)
  w.river=!!bank
  if(bank&&!front&&!w.dock&&bank.distance<=19){
    ;(tile.landingSites??=[]).push({...bank,id:f.id+'/'+w.index,seed:a.seed})
  }
  frame(tile,a,w,modern)
  const street=front||w.plaza
  const veranda=open&&!w.dock&&(bank||street&&pattern.balcony!==7)
  const pitch=bank?1.62:street?1.11:.58
  const depth=Math.min(gap-.084,pitch+.069*(pattern.crown%4))
  const canopy={...w,cover:T.greyTile,flare:0,plaza:w.plaza||!!bank}
  const eave=(h,d,k)=>sweptEave(tile,canopy,len*.5,len-.126,h,d,k,roof,ink)
  if(open&&(!modern||bank||front)){
    eave(top-.024,depth,(modern?.069:.167)+pattern.crown*.021)
  }else{
    const d=Math.min(.262,gap-.012)
    m.panel(q(len*.5,d),u,top-.213,len,.229,ink,T.wood)
    m.flat(q(len*.5,d*.5),u,top+.016,len,d,roof,T.greyTile,len/2,.12)
  }
  if(front&&!w.dock){
    if(gap>1.164)chineseGate(tile,a,canopy)
    else if(store&&w.title)tile.label?.(q(len*.5,.161),u,y+2.574,len-.182,.449,w.title,ink,w.flip,{ink:0xffdea3})
  }
  if(!open)return
  for(const cut of w.windows)casement(tile,a,w,cut,modern)
  if(!veranda||depth<.948||len<3.22)return
  if(bank&&!front&&levels>1)eave(y+dy+.044,depth,.141)
  for(let j=1;j<levels&&j<=5;j++){
    if(front&&store&&j===1)continue
    gallery(tile,a,w,j,depth,modern)
  }
}
