import {localPrint} from './print-editions.js'
import {louvres} from './window-dressing.js'
import {T} from './mesh.js'
import {architecture,cityAt} from './regions.js'
import {sweptEave} from './chinese-roofs.js'
import {gardenProps} from './garden-props.js'
import {at,bounds,hash,hits,random,rect,ringsIntersect,scale,clamp} from './geo.js'

// Printed sheets are on one atlas. The axis always reads left to right
// from the public side, even on a footprint wound the other way round.
export function poster(mesh,p,u,y,w,index,face=1,color=0xffffff){
  const v=face===1?u:[-u[0],-u[1]]
  if(mesh.edition)return localPrint(mesh,p,v,y,w,index,color,false)
  mesh.panel(p,v,y,w,w*1.5,color,T.bill,.496,.496,.002+(index%2)*.5,index<2?.502:.002)
}

// Each illustrated advertisement is printed once in a shared array layer.
// Inset the UVs by a few texels so the neighbouring sign cannot bleed in.
export function mural(mesh,p,u,y,w,index,side=1,colour=0xffffff){
  const axis=side===1?u:[-u[0],-u[1]]
  if(mesh.edition)return localPrint(mesh,p,axis,y,w,index,colour,true)
  mesh.panel(p,axis,y,w,w*.5,colour,T.illustration,.484,.236,.008+(index%2)*.5,.757-Math.floor(index/2)*.25)
}

const shutters=[0x185454,0x893028,0x25444f,0x335865,0x546343,0xb93625,0xc28d3c,0x2c473e]
const plinth=[0xe3c799,0xf2dfb8,0xe3d8bb,0xc8cfb7,0xd9bf92]
export function decoration(f,seed){
  const r=random(hash(f.id+'/colour',seed))
  return {stain:r.pick(shutters),paint:r.pick(plinth),shutters:r()<.699,box:r()<.194,ink:r.int(0,3),
    stock:r()<.37,r:random(hash(f.id+'/trim',seed))}
}

// Plants share the near facade batch. Their seed is independent of the
// openings so a change to a leaf cannot move a shutter or a collision.
function windowGarden(m,q,u,x,y,seed){
  const r=random(hash(q(x,.327).join('/')+'/sill',seed))
  const green=r.pick([0x66774d,0x607553,0x737541,0x53694b])
  const blooms=r.pick([0xad5341,0xd9b384,0xaf6046,0x937746])
  m.flat(q(x,.327),u,y-.045,1.12,.337,0x40362b,T.gravel,.33,.23)
  for(let i=-2;i<=2;i++){
    const a=x+i*.196+r(-.023,.023),z=r(.278,.405),size=r(.21,.366)
    m.panel(q(a,z),u,y-.085,.412,size*1.24,scale(green,r(.85,1.23)),T.weeds)
    const p=(l,d,h)=>at(q(a+l,z+d),y+h)
    m.quad(p(-.148,-.068,-.063),p(.148,-.068,-.063),p(.189,.137,size*.65),p(-.193,.137,size*.65),green,T.leaf,1,1,[0,.81,.46])
    if(r()<.5)continue
    // Short dry flower stems and two irregular heads on each stalk.
    const point=p(.03,-.012,size*.73)
    m.tri(p(-.01,0,-.052),p(.005,0,-.052),point,green)
    for(const t of [-1,1]){
      const top=p(.033+t*.03,-.015,size*.79)
      m.tri(point,top,p(.012+t*.046,.022,size*.747),scale(blooms,t>0?.76:1.16))
      m.tri(point,p(.008+t*.031,-.038,size*.85),top,blooms)
    }
  }
  m.panel(q(x+r(-.28,.28),.558),u,y-.271,.63,.364,scale(green,.9),T.ivy)
}

// Flat slats are resolved in the material, with full-depth projecting
// boards at close range. A separate random stream preserves all openings.
export function dressWindow(tile,o,q,u,flip,x,dx,w,h,base,level,front,store,mid,shade,boxOnly=false){
  const {paint,stain,r}=o,n=tile.near,m=tile.base
  const clearance=(dx-w)/2-.124
  if(level<4&&o.shutters&&clearance>.258){
    const board=Math.min(w*.36,clearance)
    for(const s of [-1,1]){
      const edge=x+s*(w*.5+.102),cx=edge+s*board*.5
      if(front&&!level&&Math.abs(cx-mid)<1.109+board*.5)continue
      const lost=r()<.048
      if(lost)continue
      const finish=scale(stain,r(.873,1.177))
      if(boxOnly)continue
      louvres(m,q(cx,.082),u,base,board,h,finish,s,shade)
      if(!level){
        n.wall(q(edge,.004),q(edge,.082),base,h,scale(stain,.64),T.wood)
        n.wall(q(edge+s*board,.082),q(edge+s*board,.009),base,h,scale(stain,.91),T.wood)
        for(const z of [.128,h-.155])n.box(q(edge+s*.039,.099),base+z,.125,.033,.027,0x293331,T.metal,u)
      }
    }
  }
  if(!boxOnly&&level<3)n.panel(q(x,.13),u,base+h-.01,w+.19,.081,paint,T.wood,.57,.033)
  if(o.box&&level<2&&!store&&w>1.18&&r()<.49&&(!front||level||Math.abs(mid-x)>w+1.5)){
    const p=q(x,.327),[width,height,depth]=gardenProps.planter,y=base-.344
    // Shared walls and narrow returns can put a neighbour's window box
    // inside a flat. Check the whole projection after consuming the trim
    // roll, before emitting either the visible plants or the obstacle.
    const footprint=rect(p,u,width+.042,depth+.08),box=bounds(footprint)
    if(tile.blocks?.some(b=>b.tags.building&&hits(box,b.box)&&ringsIntersect(footprint,b.p)))return
    tile.prop('planter',p,flip===1?[-u[0],-u[1]]:u,y,0xc5b79a)
    tile.obstacle(p,u,width,depth,y-.012,height)
    windowGarden(n,q,u,x,base,tile.seed)
    for(const s of [-.41,.41])n.box(q(x+s,.21),base-.408,.07,.078,.457,scale(stain,.73),T.metal,u)
  }
}

export function portico(tile,g,d){
  const {f,q,u,front,aim,corridor}=g,y=d.y
  const r=random(hash(f.id+'/portico',tile.seed)),n=tile.near,m=tile.base
  const clearance=Math.min(g.right,-g.left,d.bay?(d.tier>0?1.594:1.29):Infinity)
  if(clearance<1.18)return
  const long=r()<.49&&clearance>2.45
  const half=long?Math.min(clearance-.27,r(2.2,4.29)):Math.min(clearance-.079,r(1.33,2.24))
  const depth=Math.min(r(1.21,2.21),front-.48)
  const point=(x,z,h)=>at(q(x,z),y+h)
  const corner=half-.224
  const posts=depth>=1.04&&corner>corridor+.06&&[-1,1].every(s=>{
    const p=q(s*corner,depth-.174)
    return g.clear(p,.22)&&Math.abs(tile.h(p)-y)<.32&&Math.abs(s*corner-aim*depth)>corridor
  })
  const district=cityAt(tile.world,f.id,d.p)
  // The entrance already has a local canopy. Keep the deeper porches
  // (including their posts, shadows and clearances) on larger gardens.
  const regional=(district?.chinese||district?.lang==='ar')&&architecture(tile.world,f)
  const local=(regional?.chinese||regional?.medina)&&regional
  const cover=tile.porchCovers?.get(d)
  if((local||cover)&&!posts)return
  const {stain,paint}=cover??(local?{stain:local.medina?local.trim:0x70655d,paint:local.ink}:decoration(f,tile.seed))
  const tall=posts&&!long&&r()<.68
  const deep=posts?depth:clamp(depth,.52,.945)
  const timber=scale(stain,.75)
  const roof=r.pick([0x37494c,0x665449,0x95372a,0x3b686c,0x323e53])
  const concrete=cover&&!cover.timber
  const h=2.532,post=concrete?T.metal:T.wood
  if(posts){
    // Keep the walkable top level with the floor, with a low stone lip.
    g.deck=g.reserve(q(0,deep*.5),half*2,deep+.154)
    m.box(q(0,deep*.5),y-.271,half*2-.12,.274,deep,local||concrete?0x948b7f:0xad9275,local?T.ashlar:concrete?T.slab:T.wood,u)
    n.box(q(0,deep),y-.17,half*2-.1,.157,.154,timber,post,u)
    for(const s of [-1,1]){
      const x=s*corner,z=deep-.174,p=q(x,z)
      m.box(p,y-.06,.133,h+.106,.137,paint,post,u)
      m.box(p,y-.117,.257,.832,.256,stain,local?T.ashlar:concrete?T.slab:T.wood,u)
      for(const lift of [.047,.72,h-.176,h-.104])n.box(p,y+lift,.286,.068,.297,paint,post,u)
      n.beam(point(x,z,h-.573),point(x-s*.46,z,h-.042),.062,paint,post,4)
      n.beam(point(x,z,h-.573),point(x,z-.498,h-.042),.062,paint,post,4)
      tile.solid(p,p,y-.1,h+.1,null,.135)
      tile.solids.at(-1).garden=true
      tile.yardSpace.push([p,.19,.19,u])
    }
    tile.shadows.push([q(0,deep*.53),half+.37,deep*.84,Math.atan2(u[1],u[0])])
  }else{
    for(const s of [-1,1])n.beam(point(s*corner,.05,h-.41),point(s*corner,deep-.04,h-.05),.042,stain,T.wood,4)
  }
  if(cover){
    cover.width=half*2
    cover.depth=deep
    return
  }
  if(local?.medina){
    m.box(q(0,deep-.157),y+h-.043,half*2,.127,.177,paint,T.wood,u,true)
    const count=Math.ceil(half*4)
    for(let i=0;i<=count;i++){
      const x=(i/count-.5)*(half*2-.176)
      n.beam(point(x,.06,h+.577),point(x,deep+.131,h+.034),.066,paint,T.wood,4)
    }
    m.quad(point(-half,deep+.06,h+.125),point(half,deep+.06,h+.125),
      point(half,.022,h+.638),point(-half,.022,h+.638),stain,T.cloth,2,2)
    n.panel(q(0,deep-.169),u,y+h-.279,corner*2,.244,paint,T.screen,count*2,1)
    return
  }
  if(local?.lane==='shikumen'){
    // Keep the porch and its two posts. Cover its outer bay with a pair
    // of tiled slopes so the raised stone gate behind can stand clear.
    const beam=deep-.174,cap=y+h+.222
    const depth=Math.min(.494,(beam-.39)*.84)
    m.box(q(0,beam),y+h-.049,half*2,.155,.219,paint,T.wood,u,true)
    for(const s of [-1,1]){
      n.beam(point(s*corner,.06,h-.025),point(s*corner,beam,h-.025),.061,paint,T.wood,4)
      const face={u,q:(x,z)=>q(x,beam+s*z),flare:.119,cover:T.greyTile}
      sweptEave(tile,face,0,half*2,cap,depth,.112,local.roof,paint)
    }
    n.panel(q(0,beam+.134),u,y+h-.253,corner*2,.193,paint,T.screen,Math.ceil(half*4),1)
    return
  }
  if(local&&local.chinese!=='avenue'){
    sweptEave(tile,g,0,half*2-.24,y+h+deep*.266,deep,.213,local.roof,local.ink)
    n.panel(q(0,deep-.163),u,y+h-.289,corner*2,.217,paint,T.screen,Math.ceil(half*4),1)
    return
  }
  m.box(q(0,deep*.51),y+h-.098,half*2,.124,deep*1.016,paint,T.wood,u,true)
  if(local)return
  n.box(q(0,deep+.016),y+h-.071,half*2+.036,.033,.071,stain,T.wood,u)
  if(tall){
    const crest=2.99,a=point(-half,deep,h),b=point(half,deep,h),c=point(0,deep,crest)
    m.tri(a,b,c,stain,T.siding,half*.8,.16)
    for(const s of [-1,1]){
      const side=s*(half+.073)
      m.quad(point(side,0,h),point(side,deep+.096,h),point(0,deep+.096,crest),point(0,0,crest),roof,T.seam,deep/3,half/3)
      m.beam(point(side,deep+.089,h),point(0,deep+.089,crest),.067,paint,T.wood,4)
    }
    n.panel(q(0,deep+.006),u,y+h+.084,.64,.179,paint,T.louver)
  }else{
    m.quad(point(-half-.07,deep+.088,h),point(half+.07,deep+.088,h),point(half+.07,.0,h+.341),
      point(-half-.07,0,h+.341),roof,T.seam,half*.733,deep/2)
    for(const s of [-1,1]){
      const x=s*half
      m.tri(point(x,deep,h),point(x,0,h),point(x,0,h+.341),stain,T.wood)
      m.beam(point(x,deep+.044,h),point(x,0,h+.341),.049,paint,T.wood,4)
    }
  }
  // A fitted threshold already has a lamp. Raise the porch lantern
  // above the plaque when its bracket uses the same side of the door.
  if(clearance>1.175&&!d.porch){
    const v=r()<.5?-1.038:1.038,p=q(v,.281)
    const base=y+(v>0&&f.tags['addr:housenumber']?.32:0)
    d.porch={p,y:base+1.814,kind:'porch',out:d.out}
    n.box(q(v,.097),base+1.719,.088,.317,.179,timber,T.metal,u)
    n.box(q(v,.185),base+2.011,.064,.054,.262,0x534333,T.metal,u)
    n.pole(p,base+1.677,.274,.079,r()<.59?0xffca70:0xa2764c,T.light,6,.103)
    n.pole(p,base+1.928,.093,.148,timber,T.metal,6,.043)
    n.pole(p,base+1.626,.063,.038,timber,T.metal,6,.111)
  }
}

// Use the original decoration stream so later windows keep their state.
// Tops tuck behind the gutter. Stagger the centres and lean the hanging
// stems away from the entrance, keeping both edges on the actual facade.
export function trailingIvy(n,q,u,len,top,height,door,r,pier){
  let x=r(.15,len-.15)
  const side=door==null||x<door?-1:1
  if(door!=null&&Math.abs(x-door)<1.495)x=door+side*1.495
  // On a fitted facade the vine follows a solid jamb between real cuts.
  // Keep the seasonal draws even when the whole wall is a party wall.
  let margin=Infinity
  if(pier){
    const step=len/pier.cols
    x=clamp(Math.round(x/step),1,pier.cols-1)*step
    margin=pier.cols<2||pier.gap<.273?0:step*.5
    for(const o of pier.cuts)margin=Math.min(margin,Math.abs(o.x-x)-o.w*.5-.081)
  }
  for(let k=0;k<4;k++){
    const size=r(1.2,3.7),d=r(.15,Math.min(height,6))
    const sway=r(-.55,.55),c=r.pick([0x7d8a46,0x424c2a,0x8e532c,0x4a562d])
    if(d<.678||k>1&&size<1.749)continue
    const root=top-.129-.022*k,z=.164+k*.017
    const w=Math.min(len-.18,size*(k===0?.84:.526),.694+d*.52,margin*1.81)
    if(w<.194)continue
    const half=w*.5
    const shift=v=>pier?clamp(v,x-margin+half,x+margin-half):clamp(v,half+.034,len-half-.034)
    const hi=shift(x+sway)
    if(door!=null&&Math.abs(door-hi)<.89)continue
    const lo=shift(hi+sway*.611)
    // Fitted entries have a street plaque on the left and a number on
    // the right. Stop the vine at the lintel wherever it crosses either.
    const entry=pier&&door!=null&&Math.min(lo,hi)-half<door+1.485&&Math.max(lo,hi)+half>door-2.99
    const base=top-Math.min(height-(entry?2.37:.182),d+.374)
    if(entry&&root-base<.24)continue
    n.quad(at(q(lo-half*.832,z+.047),base),at(q(lo+half*.832,z+.047),base),
      at(q(hi+half,z),root),at(q(hi-half,z),root),c,T.ivy)
    if(!k)n.panel(q(hi,.236),u,root-.476,Math.min(w,1.171),.495,scale(c,.89),T.leaf)
  }
}
