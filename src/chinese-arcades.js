import {at,blocksWalk,clamp,dist2,scale,segDist2,width} from './geo.js'
import {T} from './surfaces.js'
import {storeType} from './regional-signs.js'
import {arcadeUpper} from './chinese-shophouses.js'
import {lantern} from './chinese-streets.js'

// A roofed pavement belongs to the row. Shops change their fittings
// individually, but share the same section and spring line along the block.
const lacquer=[0x5d201c,0x20423a,0x853323,0x1c354c,0x284c52,0x402923]
const stone=[0xf2e4ca,0xe9ddcc,0xe3ddc4,0xd8d8cf,0xf2dcae]
const plaster=[0xf5edd7,0xbdd4c9,0xdcc095,0xd5d1cc,0xf1d7bd,0xd5dfd8]
const bronze=0xb99255

export function arcadePalette(a,material){
  const {seed,block}=a
  // Older rows have shallow segmental arches or ogee parapets. Later
  // shops use square concrete beams with ribbed terrazzo end bays.
  const period=(block>>>9)%5
  a.arcade=period<2?'arch':period===2?'gallery':period===3?'streamline':'beam'
  a.ink=lacquer[(seed>>>4)%lacquer.length]
  a.trim=scale(stone[(seed>>>6)%stone.length],.967+(block%8)*.009)
  if(!material||material==='plaster'){
    a.c=scale(plaster[((block>>>7)+(seed>>>11)%3)%plaster.length],.876+(seed%6)*.017)
  }
}

export function arcadePlan(a,w){
  const {len,gap,dy,y,mid,dw}=w
  const period=a.arcade
  const deep=period==='arch'||period==='gallery'
  const d=Math.min(gap-.164,deep?2.01:period==='beam'?1.496:1.846)
  if(d<.76||dy<2.699||len<3.12)return
  const span=len-.376
  const bays=clamp(Math.round(span/(deep?3.45:4.41)),1,8)
  const deck=y+clamp(dy-.061,2.906,3.56)
  const spring=deep?y+2.344:deck-.361
  const posts=[]
  const bay=w.bay
  const pier=x=>{
    if(Math.abs(mid-x)<dw*.5+.638||bay&&Math.abs(mid+bay.offset-x)<bay.w*.5+.77)return
    if(!posts.length||x-posts.at(-1)>1.647)posts.push(x)
  }
  // Centre a generous bay on the real doorway, then divide the two
  // remaining wings separately. A central post would split the approach.
  const half=Math.max(dw*.5+.686,1.688)
  if(deep&&Math.min(mid,len-mid)>half+1.965){
    const left=mid-half-.188,right=span-left-half*2
    const nl=Math.max(1,Math.round(left/3.06)),nr=Math.max(1,Math.round(right/3.06))
    for(let i=0;i<=nl;i++)pier(.188+left*i/nl)
    for(let i=0;i<=nr;i++)pier(mid+half+right*i/nr)
  }else for(let i=0;i<=bays;i++)pier(.188+span*i/bays)
  return {d,step:span/bays,bays,posts,spring,deck,deep}
}

// Test the actual foot of a pier against the approach to every doorway,
// the public path network and the edges of the road. Use a wall bracket
// over narrow or sloped footways instead of consuming pedestrian space.
export function canBear(tile,w,x,d){
  if(d<1.66||!tile.paths)return false
  const p=w.q(x,d)
  if(Math.abs(tile.h(p)-w.y)>.244)return false
  for(const f of tile.paths){
    if(blocksWalk(f,p,.632,.414))return false
    const min=width(f.tags)*.5+.57
    for(let i=1;i<f.p.length;i++)if(segDist2(p,f.p[i-1],f.p[i])<min*min)return false
  }
  for(const f of tile.entrances)if(dist2(f.p[0],p)<2.56)return false
  for(const f of tile.lampPoints)if(dist2(f.p[0],p)<1.21)return false
  return true
}

function bearing(tile,a,w,plan,x){
  const {q,u,y}=w,{d,deck,spring}=plan
  const m=tile.base,n=tile.near
  const z=d-.178,p=q(x,z),stone=scale(a.trim,.708)
  if(canBear(tile,w,x,z)){
    const {box}=tile
    if(!box||p[0]-box[0]>2&&p[1]-box[1]>2&&box[2]-p[0]>2&&box[3]-p[1]>2){
      ;(tile.arcadePiers??=[]).push({p,q,u,x,z,spring,stone,trim:a.trim})
    }
  }
  // Paired knees resolve into a beam above the transom. Every brace
  // clears both the highest retail opening and the moving door.
  const foot=at(q(x,.104),y+2.555)
  m.beam(foot,at(q(x,z),deck-.166),.083,a.ink,T.wood,4)
  n.beam(at(q(x,z*.61),deck-.109),at(q(x,z),spring+.121),.049,a.ink,T.wood,4)
  m.box(q(x,d*.5),deck-.232,.201,.142,d-.021,a.trim,T.plaster,u,true)
  m.box(p,spring+.011,.325,deck-spring-.045,.35,a.trim,T.plaster,u,true)
  n.box(p,spring-.045,.368,.115,.356,stone,T.dressedStone,u,true)
}

// Reserve space for existing loot, parked vehicles and public furniture
// before filling in the independent outer piers of a gallery.
export function seatPiers(tile){
  for(const {p,q,u,x,z,spring,stone,trim} of tile.arcadePiers){
    const base=tile.h(p)
    if(tile.solids.some(s=>s.y<spring&&s.y+s.h>base-.1&&segDist2(p,s.a,s.b)<(s.r+.53)**2))continue
    if(tile.containers.some(c=>dist2(p,c.p)<1.49)||tile.fixtures.some(c=>c.p&&dist2(p,c.p)<1.49))continue
    if(tile.vehicles.some(v=>dist2(p,v.p)<10)||tile.spawns.some(v=>v.p&&dist2(p,v.p)<1.69))continue
    tile.base.box(p,base-.169,.274,spring-base+.232,.308,trim,T.ashlar,u)
    tile.base.box(p,base-.173,.359,.638,.351,stone,T.dressedStone,u)
    tile.near.box(p,base+.458,.343,.095,.354,trim,T.slab,u)
    tile.near.panel(q(x,z+.158),u,base+.621,.162,spring-base-.792,stone,T.plaster)
    tile.solid(q(x-.052,z),q(x+.052,z),base-.089,spring-base+.141,null,.157)
  }
}

const vault=[[-1,0],[-.896,.47],[-.69,.772],[-.37,.948],[0,1],[.37,.948],[.69,.772],[.896,.47],[1,0]]
function arch(tile,a,w,l,right,d,spring,deck){
  const {q}=w
  const r=(right-l)*.5,x=l+r,h=deck-spring-.174
  const point=(i,z,band=0)=>{
    const [u,v]=vault[i]
    return at(q(x+u*(r-.122+band),z),spring+v*(h+band))
  }
  const rim=i=>at(q(l+r*(1+vault[i][0]),d),deck-.081)
  const shadow=scale(a.trim,.641)
  for(let i=1;i<vault.length;i++){
    const b=point(i-1,d),c=point(i,d)
    tile.base.quad(b,c,rim(i),rim(i-1),a.trim,T.plaster)
    tile.near.quad(b,point(i-1,d-.218),point(i,d-.218),c,shadow,T.ashlar)
    const p=j=>point(j,d+.013,.068)
    tile.near.quad(point(i-1,d+.013),point(i,d+.013),p(i),p(i-1),scale(a.ink,1.35),T.dressedStone)
  }
  tile.near.box(q(x,d+.023),spring+h-.043,.141,.155,.083,shadow,T.slab,w.u)
}

// Hang the name on the street edge of the gallery. The street number
// remains at the door so it can be read while walking below the roof.
function board(tile,a,w,d,base){
  const {q,u,len,mid,flip}=w
  const text=w.title||storeType('zh',w.type,a.seed)
  const modern=a.arcade==='beam'||a.arcade==='streamline'
  const span=Math.min(len-.31,Math.max(w.dw+.437,Math.min(7.485,text.length*.744+1.069)))
  const x=clamp(mid,span*.5+.091,len-span*.5-.091)
  const h=modern?.568:.526,m=tile.base,n=tile.near
  const colour=modern&&a.seed%2===0?0xa2281e:a.ink
  m.box(q(x,d-.072),base,span,h,.151,colour,T.wood,u,true)
  const style={ink:modern?0xfffbe3:0xffdb85,glow:modern}
  if(w.chain)style.local=text
  tile.label(q(x,d+.011),u,base+.047,span-.223,h-.086,w.chain||text,colour,flip,style)
  for(const offset of [.012,h-.037])n.panel(q(x,d+.014),u,base+offset,span-.034,.024,bronze,T.brass)
  for(const s of [-1,1]){
    n.panel(q(x+s*(span*.5-.057),d+.019),u,base+.023,.041,h-.046,bronze,T.brass)
    const l=x+s*span*.5,delta=s<0?l:len-l
    if(delta>.56&&d>.582){
      const width=delta-.234
      n.panel(q(l+s*delta*.5,d-.099),u,base+.14,width,.251,scale(a.ink,1.423),T.fret,Math.round(width/.256),1)
    }
  }
}

function shades(tile,a,w,d,deck){
  const {q,len,door,out}=w,m=tile.base,n=tile.near
  const z=d-.476,c=len*.5,y=deck-.28
  const gap=Math.min(len*.312,len*.5-.373)
  for(const dir of [-1,1]){
    const pos=q(c+gap*dir,z)
    m.pole(pos,y+.07,.196,.171,a.ink,T.metal,8,.05,false)
    n.pole(pos,y+.051,.042,.176,bronze,T.brass,8,.172,false)
    m.pole(pos,y,.064,.085,0xffcb76,T.shopLamp,7,.126)
  }
  if(!door)return
  const span=len-.094
  door.awning={p:q(c,d),y:deck,depth:d,span,left:tile.h(q(.047,d)),right:tile.h(q(len-.047,d))}
  door.shopLamp={kind:'fascia',p:q(c,z),y,out,gap,depth:d}
}

function promenade(tile,a,w,plan){
  const {q,len,u}=w,{step,d,bays,deck,spring,posts,deep}=plan
  const m=tile.base,n=tile.near
  const width=len-.09,mid=len*.5,base=deck-.129
  m.box(q(mid,d*.5),base,width,.161,d,a.trim,T.plaster,u,true)
  n.flat(q(mid,d*.52),u,base-.007,width-.109,d*.704,scale(a.c,.736),T.boards,len*.27,d*.48)
  for(const x of posts)bearing(tile,a,w,plan,x)
  for(let i=0;i<bays;i++){
    const x=.188+i*step
    // Keep the opening over an entrance visually continuous when a
    // door happens to be centred on a normal pier line.
    if(!deep){
      m.box(q(x+step*.5,d-.091),base-.158,step,.217,.168,a.trim,T.slab,u,true)
      n.panel(q(x+step*.5,d+.008),u,base-.128,step,.056,a.ink,T.wood)
    }
    if(deep&&step>2.36){
      n.panel(q(x+step*.5,.162),u,w.y+2.593,step-.206,base-w.y-2.618,a.ink,T.screen,Math.round(step/.279),1)
    }
  }
  if(deep)for(let i=1;i<posts.length;i++){
    const l=posts[i-1],r=posts[i]
    arch(tile,a,w,l,r,d,spring,deck)
    // Carry the arcade up to the first floor. The gallery sits in front
    // of the original windows and stays open all the way back to them.
    if(w.levels<2||d<1.264||a.arcade!=='arch')continue
    const eave=w.y+w.dy*2-.173
    if(eave-deck<2.715)continue
    for(const x of i===1?[l,r]:[r]){
      m.box(q(x,d-.129),deck+.367,.177,eave-deck-.359,.223,a.trim,T.plaster,u)
      n.box(q(x,d-.129),eave-.929,.282,.124,.253,scale(a.trim,.827),T.ashlar,u)
    }
    arch(tile,a,w,l,r,d-.013,eave-.864,eave)
    m.box(q((l+r)*.5,(d+.031)*.5),eave-.116,r-l+.012,.144,d+.031,a.trim,T.slab,u,true)
    m.panel(q((l+r)*.5,d+.027),u,eave-.105,r-l,.087,a.ink,T.ceramic)
  }
  const fascia=deep?deck-.093:Math.max(spring+.111,deck-.298)
  m.box(q(mid,d-.11),fascia,width,.471,.289,a.trim,T.slab,u,true)
  m.panel(q(mid,d+.041),u,fascia+.429,width,.074,a.ink,T.ceramic,width/.333,1)
  board(tile,a,w,d+.117,fascia-.068)
  shades(tile,a,w,d,deck)
  if(deep&&step>2.32&&d>1.41&&(a.seed>>>7)%4!==1){
    const r=Math.min(.184,(deck-w.y-2.181)/5.6)
    for(const side of [-1,1]){
      const xx=mid+side*Math.min(mid-.489,w.dw*.5+1.07)
      lantern(tile,w,xx,d*.474,deck-.163-3.073*r,r,0xc82a16)
    }
  }
}

export function arcadeWall(tile,f,a,w){
  if(w.gap<.143)return
  const entry=w.front&&!w.dock
  const plan=entry&&w.store&&arcadePlan(a,w)
  if(plan)promenade(tile,a,w,plan)
  else if(entry&&w.store&&w.gap>.488)board(tile,a,w,.465,w.y+2.564)
  arcadeUpper(tile,a,w,plan)
}
