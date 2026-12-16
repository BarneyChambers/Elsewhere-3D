import {structureAt} from '../Elsewhere/src/grade.js'
import {add,at,dist,lerp,mix,normal,scale,street,sub,unit } from './geo.js'
import {T} from './mesh.js'
import {lanternCourt} from './isle-squares.js'
import {sections,ribbon,railing,reserve,crossing,upright,middleY,clampSpan,signboard} from './isle-craft.js'

// A single sweep owns the deck edges. In particular at a spiral overlap
// a pier may go either side of the lower carriageway, never down its middle.
function feet(tile,f,e,routes){
  const {timber,width:w,posts}=f.isle
  if(!posts||e.start%posts>e.len&&e.len<posts)return
  const material=timber?T.wood:T.concrete,c=timber?0x674a36:0xb8afa2
  const y=middleY(e)-.29,base=tile.relief.height(...e.p)
  if(y<=base+.16)return
  const offsets=timber?[-w*.37,w*.37]:[0]
  let supported=false
  for(const x of offsets){
    const p=add(e.p,e.v,x)
    if(crossing(routes,p,base-2,y-1,.97))continue
    upright(tile,p,base-1,y,.21+(timber?0:.54),c,material,8)
    supported=true
    if(timber)tile.near.pole(p,Math.max(.1,y-.58),.16,.234,0x494643,T.metal,8)
  }
  if(!supported&&!timber){
    // Straddle a lower deck with an open portal.
    const offset=w*.5+1.4
    const legs=[-offset,offset].map(x=>add(e.p,e.v,x))
    if(legs.some(p=>crossing(routes,p,base-2,y-1,.74)))return
    for(const p of legs)upright(tile,p,tile.relief.height(...p)-1,y,.52,c,material,8)
    tile.base.box(e.p,y-.98,offset*2+1,.95,1.8,c,T.concrete,e.v,true)
    return
  }
  tile.base.box(e.p,y-(timber?.26:.74),w*.93,timber?.31:.78,timber?.48:1.81,c,material,e.v,true)
}
function guard(tile,e,offset,routes,timber){
  const a=add(e.a,e.left,offset),b=add(e.b,e.right,offset)
  const n=Math.ceil(e.len/1.4)
  let l=-1
  for(let i=0;i<=n;i++){
    const t=(i+.5)/n,q=lerp(a,b,t),h=mix(e.h,e.y,t)
    const clear=i<n&&!crossing(routes,q,h-1.84,h+1.84,.72)
    if(clear&&l<0)l=i/n
    if(!clear&&l>=0){
      railing(tile,lerp(a,b,l),lerp(a,b,i/n),mix(e.h,e.y,l),mix(e.h,e.y,i/n),
        timber?0x925834:0x436060,timber)
      l=-1
    }
  }
}
function shelter(tile,e,role,w,routes){
  const m=tile.base,n=tile.near,arcade=role==='arcade',glass=role==='glass'
  const tunnel=role==='tunnel'||role==='bore',h=arcade?4.15:glass?3.4:5.55
  const y=middleY(e),lining=arcade?0xd6be95:0xb4ac9f
  const stone=arcade?T.ashlar:T.concrete
  ribbon(m,e,w+.84,h+.37,.42,arcade?0xa34831:glass?0x556e73:lining,arcade?T.tiles:stone)
  for(const side of [-1,1]){
    const d=(w*.5+(arcade?-.18:.15))*side,p=add(e.p,e.v,d)
    const a=add(e.a,e.left,d),b=add(e.b,e.right,d)
    if(tunnel||role==='gallery'&&p[0]>e.p[0]){
      const count=Math.ceil(e.len/1.25)
      for(let i=0;i<count;i++){
        const left=lerp(a,b,i/count),right=lerp(a,b,(i+1)/count)
        const mid=lerp(left,right,.5),base=mix(e.h,e.y,(i+.5)/count)
        if(crossing(routes,mid,base-.78,base+.78,.55))continue
        m.box(mid,base-.36,dist(left,right)+.03,h+.56,.37,lining,T.precast,e.u)
        n.box(mid,base+1.1,dist(left,right)+.03,.29,.39,0x29868c,T.enamel,e.u)
        tile.solid(left,right,base-.16,h+.26,null,.19)
      }
    }else if(glass){
      // The side stair enters through the glazing. Cut out its landing
      // in both the glass and the lower rail, leaving a lintel overhead.
      const count=Math.ceil(e.len/1.25)
      for(let i=0;i<count;i++){
        const l=lerp(a,b,i/count),r=lerp(a,b,(i+1)/count),q=lerp(l,r,.5)
        const lo=mix(e.h,e.y,i/count),hi=mix(e.h,e.y,(i+1)/count)
        if(crossing(routes,q,y-.84,y+.84,.5))continue
        tile.glass.quad(at(l,lo+.29),at(r,hi+.29),at(r,hi+h),at(l,lo+h),0x85bcc6,T.glass)
        m.box(q,(lo+hi)*.5,dist(l,r),.43,.13,0x476b6d,T.metal,e.u)
        m.pole(l,lo,h,.055,0x385456,T.metal,5)
      }
      m.box(p,y+h-.21,e.len,.19,.15,0x355158,T.metal,e.u)
    }else if(!crossing(routes,p,y-.6,y+.6,.68)){
      upright(tile,p,y-.23,y+h,.23,lining,stone)
      for(const lift of [-.08,h-.55])m.box(p,y+lift,.76,.59,.76,lining,stone,e.u)
      m.beam(at(p,y+h-.96),at(add(p,e.u,1.24),y+h),.12,lining,stone,5)
      m.beam(at(p,y+h-.96),at(add(p,e.u,-1.24),y+h),.12,lining,stone,5)
    }
  }
  if(e.start%12<e.len){
    n.box(e.p,y+h-.26,1.94,.14,.33,arcade?0xffd486:0xe6fcff,T.light,e.u,true)
    tile.lights.push({p:e.p,y:y+h-.54,kind:'strip'})
  }
}

function arch(tile,f){
  const m=tile.base,run=dist(...f.p),segments=41
  const u=unit(sub(f.p[1],f.p[0])),v=normal(u),h=f.structure.start
  // Erode both edges from the same span profile. Fractures follow the
  // ledges around the soffit and keep the central swimming lane clear.
  function section(i,s){
    const t=i/segments,p=lerp(...f.p,t)
    const scallop=.53*Math.sin(31*t+.6*s)+.31*Math.cos(79*t+s)+.12*Math.sin(211*t)
    const high=h+.12+.26*Math.sin(t*18+s)+.41*scallop
    const bottom=-1.7+(1-(2*t-1)**2)*(f.isle.rise+1.7)+.52*scallop
    return [0,.2,.26,.53,.83,1].map((a,k)=>{
      const rib=.71*Math.sin(13*t+s+a*1.97)+.5*Math.cos(28*t+3*a)
      const width=k===5?f.isle.width/2+.36:5.71+scallop+rib+(k===1||k===3?.51:0)
      return at(add(p,v,s*width),mix(bottom,high,a))
    })
  }
  for(let i=0;i<segments;i++){
    const q=lerp(...f.p,(i+.5)/segments)
    if(!tile.owns(q))continue
    const edge=[]
    for(const s of [-1,1]){
      const a=section(i,s),b=section(i+1,s)
      edge.push([a[0],b[0]])
      for(let k=1;k<a.length;k++){
        const c=[0,0x554e46,0x625749,0x786553,0x685e56,0x81775f][k]
        m.quad(a[k-1],b[k-1],b[k],a[k],c,T.gorgeWall,run/segments/3,(a[k][1]-a[k-1][1])/3)
      }
      const l=add(lerp(...f.p,i/segments),v,s*4.7)
      const r=add(lerp(...f.p,(i+1)/segments),v,s*4.7)
      m.quad(a.at(-1),b.at(-1),at(r,h-.11),at(l,h-.11),0x766f50,T.stone)
      if(Math.min(a[0][1],b[0][1])<1.6){
        const c=[a[0][0],a[0][2]],d=[b[0][0],b[0][2]]
        tile.solid(c,d,-1.7,h+1.7,null,.31)
        tile.glass.flat(lerp(c,d,.5),u,.12,3.6,4.7,0xdef6ef,T.foam,2,2,-1,-1)
      }
    }
    const [[a,b],[c,d]]=edge
    m.quad(a,b,d,c,0x59534b,T.gorgeWall,.57,4)
    if(Math.min(a[1],b[1],c[1],d[1])<1.6)tile.solid(add(q,v,-5.6),add(q,v,5.6),-1.7,h+1.7,null,.46)
  }
}
// Surface paint and advance warnings use the surveyed road sections,
// so the boards, timer and atlas all share the west portal datum.
function coastFurniture(tile,f,e){
  const {p,v,u,start,len}=e,k=f.isle,m=tile.base,n=tile.near
  const deck=middleY(e),half=k.width*.5
  if(k.role==='bore'){
    const gantry=(along,label,colour)=>{
      const q=lerp(e.a,e.b,(along-start)/len)
      const h=deck+4.03
      for(const i of [-1,1])m.pole(add(q,v,i*2.7),h+.73,.97,.058,0x555b57,T.metal,5)
      signboard(tile,q,v,h,label,colour,6.38)
    }
    if(e.first){
      const line=clampSpan(e,0,1)
      for(let i=0;i<2;i++)for(let j=0;j<16;j++){
        ribbon(n,clampSpan(line,.5*i,.5),.5,.095,0,(i+j)%2?0xfff5dc:0x1a2a32,T.mark,(j-7.5)*.5)
      }
      gantry(.18,'S1     MERIDIAN     '+(k.loop.metres/1000).toFixed(2)+' km',0x115458)
    }
    const length=k.loop.marks.at(-1)
    for(const d of [63,length-63]){
      if(d>=start&&d<start+len)gantry(d,'S1     BEND   200 m',0x95430e)
    }
    for(const d of [length/2-39,length/2+39]){
      if(d>=start&&d<start+len)gantry(d,'S1     CROSSROADS',0x175570)
    }
    return
  }
  if(k.role!=='seaway')return
  // The inner and outer bands protect the extra shoulder of the curve.
  const out=k.bend?-k.bend:1
  for(const side of [-1,1]){
    const c=side===out?0xffc147:0x84e4d6
    if(!k.crest){
      ribbon(m,e,.55,.073,.25,0xa09d93,T.slab,side*(half-.23))
      ribbon(m,e,.109,.099,0,0xf6edca,T.mark,side*(half-.78))
    }
    if(start%12<len){
      const q=add(p,v,side*(half-.11))
      n.box(q,deck+.06,.11,1.06,.089,0x455861,T.metal,u,true)
      n.box(q,deck+.62,.145,.28,.142,0x152128,T.metal,u,true)
      n.box(q,deck+.68,.154,.16,.093,c,T.light,u,true)
    }
  }
  if(start%48<len&&!k.crest){
    const q=add(p,v,out*(half-.14))
    n.pole(q,deck,6.8,.069,0x536970,T.metal,6)
    const arm=add(q,v,-out*1.68)
    n.beam(at(q,deck+6.67),at(arm,deck+6.94),.074,0x536970,T.metal,5)
    n.box(arm,deck+6.79,.51,.18,.86,0xbdecf4,T.light,u,true)
    tile.lights.push({p:arm,y:deck+6.63,kind:'strip'})
  }
  if(!k.bend||e.i%5||e.j)return
  const q=add(p,v,out*(half+.18))
  m.pole(q,deck-.2,2.4,.062,0x6c6c6e,T.metal,5)
  // A folded pair of arrow boards faces each direction of travel.
  for(const dir of [-1,1]){
    const back=add(q,u,dir*.44)
    const left=add(q,v,-out*.47),right=add(back,v,out*.47)
    const centre=lerp(left,right,.5),axis=unit(sub(right,left))
    m.box(centre,deck+1.22,1.15,1.22,.08,0x213039,T.metal,axis,true)
    const front=add(centre,normal(axis),-.086*out*dir)
    const tip=at(add(front,axis,-.34),deck+1.82)
    for(const y of [1.37,2.27])m.beam(tip,at(add(front,axis,.33),deck+y),.125,0xffb326,T.enamel,5)
  }
}

export function islandRoad(tile,f){
  const k=f.isle,w=k.width,role=k.role,drive=street(f.tags),m=tile.base
  const timber=k.timber,routes=reserve(tile,f,w)
  // Continuous approaches meet end to end. A swept endpoint must not
  // be mistaken for an intersecting street and open both guard rails.
  const gaps=k.loop?routes.filter(g=>!g.isle.loop):routes
  if(role==='arch')arch(tile,f)
  const raised=+f.tags.layer>0||timber||role==='arch'||k.glass
  const stairs=f.tags.highway==='steps'
  const mat=timber?T.boards:role==='arch'?T.gorgeWall:f.tags.surface==='gravel'||f.tags.surface==='dirt'?T.gravel:
    drive?T.asphalt:stairs?T.ashlar:T.paving
  const colour=f.id.includes('/court/')?0x86756b:timber?0xad8053:role==='arch'?0x736958:mat===T.gravel?0xb29576:drive?0x646465:0xc3b59f
  sections(tile,f,role==='arcade'||k.glass?5:8,e=>{
    const {p,h,y,v,u,len}=e
    // Treads are actual horizontal boards with risers. The swept floor
    // follows the straight nosing line for a continuous walking camera.
    // The tidal ford uses the terrain mask. A mesh on the low section
    // would keep painting a dry traffic lane on top of the high tide.
    if(k.inundation!=null&&h<.3&&y<.3)return
    if(stairs&&Math.abs(y-h)>.095){
      const steps=Math.ceil(Math.abs(y-h)/.168)
      const rise=(y-h)/steps
      for(let i=0;i<steps;i++){
        const c=lerp(e.a,e.b,(i+.5)/steps),level=h+(i+.5)*rise
        m.box(c,level-.236,w,.26,len/steps+.006,colour,mat,v,raised)
        if(k.escape||!(i%5))tile.near.flat(c,v,level+.026,w-.12,k.escape?.18:.09,k.escape?0x2483b9:0xeac579,T.mark)
      }
      ribbon(m,e,w,-.12,.27,0x827464,T.slab)
    }else{
      const lift=drive?.062:stairs?.071:.084
      ribbon(m,e,w,lift,raised?.34:.135,colour,mat)
      if(drive&&w>=6&&!timber&&mat!==T.gravel){
        for(const sign of [-1,1])ribbon(m,e,.105,lift+.013,0,0xf3e6c5,T.mark,sign*(w*.5-.33))
        for(let x=Math.ceil(e.start/6)*6-e.start-3;x<len;x+=6){
          if(x+3<=0)continue
          ribbon(m,clampSpan(e,x,3),.135,lift+.018,0,0xf1ebca,T.mark)
        }
      }
    }
    if(k.rail||role==='shelf'||role==='ramp'){
      for(const side of [-1,1]){
        if(role==='shelf'&&side*v[0]>0)continue
        guard(tile,e,side*(w*.5-.09),gaps,timber)
      }
    }
    if(k.loop)coastFurniture(tile,f,e)
    if(k.posts)feet(tile,f,e,routes)
    if(role==='shelf'||role==='ramp'){
      for(const side of [-1,1]){
        const d=w*.5+.22,top=tile.relief.height(...add(p,v,side*(d+4.2)))
        const a=add(e.a,e.left,side*d),b=add(e.b,e.right,side*d)
        const base=role==='ramp'?12:top
        const high=Math.max(h,y,base),low=Math.min(h,y,base)-1
        m.box(lerp(a,b,.5),low,dist(a,b)+.12,high-low,.36,0xa4957d,T.ashlar,u)
        if(base>middleY(e)+.32)tile.solid(a,b,low,high-low,null,.18)
      }
    }
    if(role==='arcade'||role==='gallery'||role==='bore'||role==='tunnel'||k.glass)
      shelter(tile,e,k.glass?'glass':role,w,routes)
  })
}

// This rock cap closes the trench from above. Its underside always stays
// clear of the tunnel lining, even at the two low portals.
export function islandCrown(tile,f){
  const w=f.isle.width,c=0x706960,bore=tile.ids.get(f.isle.bore)
  sections(tile,f,6,e=>{
    const bottom=p=>structureAt(bore.structure,p)+5.89
    const a=bottom(e.a),b=bottom(e.b)
    ribbon(tile.base,e,w,0,0,c,T.gorgeWall)
    for(const sign of [-1,1]){
      const left=add(e.a,e.v,sign*w*.5),right=add(e.b,e.v,sign*w*.5)
      tile.base.quad(at(left,a),at(right,b),at(right,e.y),at(left,e.h),c,T.gorgeWall,2,6)
    }
    for(const [q,y,edge] of [[e.a,e.h,e.first],[e.b,e.y,e.last]]){
      if(!edge)continue
      const left=add(q,e.v,-w*.5),right=add(q,e.v,w*.5)
      tile.base.quad(at(left,bottom(q)),at(right,bottom(q)),at(right,y),at(left,y),c,T.gorgeWall,4,1)
    }
  })
}
export function islandWall(tile,f){
  const hedge=f.tags.barrier==='hedge',fence=f.tags.barrier==='fence',fort=f.tags.barrier==='city_wall'
  const m=tile.base,w=fort?3.1:fence?.09:hedge?1.24:.37,height=f.isle.height
  const ink=fort?0xb49f82:hedge?0x587240:fence?0x966843:0x98846d
  sections(tile,f,hedge?3:fort?7:5,e=>{
    const {a,b,p,h,y}=e
    if(fence){
      for(const f of [0,.5,1])m.pole(lerp(a,b,f),mix(h,y,f)-.1,height+.16,.091,ink,T.wood,5)
      for(const d of [.33,.78,1.23])m.beam(at(a,h+d),at(b,y+d),.063,ink,T.boards,5)
    }else{
      ribbon(m,e,w,height,height+.16,ink,hedge?T.hedge:T.ashlar)
      if(hedge){
        for(let j=0;j<3;j++){
          const x=(j+.5)/3,q=lerp(a,b,x),r=.58+.128*Math.sin(q[1]*5+q[0])
          tile.near.pole(q,mix(h,y,x)+height-.61,.91,r,scale(ink,1.15+.11*j),T.leaf,5,r*.61)
        }
      }else{
        ribbon(m,e,w+.14,height+.10,.21,scale(ink,1.16),T.slab)
        if(fort){
          for(const sign of [-1,1])for(const t of [.18,.53,.88])
            m.box(add(lerp(a,b,t),e.v,sign*1.28),h+height+.09,.98,1.09,.51,ink,T.ashlar,e.u)
          if(e.j%2===0)m.box(p,h-.2,1.67,height+.28,4.1,ink,T.ashlar,e.u)
        }
      }
    }
    tile.solid(a,b,Math.min(h,y)-.14,height+.17+Math.abs(h-y),null,w*.5)
  })
}
export function islandDeck(tile,f){
  const k=f.isle,y=f.structure.start,m=tile.base
  const court=f.id.includes('/court/')
  const routes=reserve(tile,f),c=court?0x896c5e:k.timber?0xad8558:k.platform?0xc1bbaa:k.garden?0x799358:0xbeb29e
  const mat=k.timber?T.boards:k.garden?T.grass:k.platform?T.slab:T.paving
  // All surveyed deck plans are rectangles. Split long roofs into short
  // spans so a crossing road still has a lid two sectors from its centre.
  const [a,b,,d]=f.p,x=dist(a,b),z=dist(a,d),nx=Math.ceil(x/19),nz=Math.ceil(z/19)
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const p=[a[0]+x*(i+.5)/nx,a[1]+z*(j+.5)/nz]
    if(!tile.owns(p))continue
    const depth=k.lid?.74:k.timber?.29:.37
    m.box(p,y-depth,x/nx,depth+.018,z/nz,c,mat,[1,0],true)
    if(k.lid&&y-tile.relief.height(...p)>3){
      tile.near.box(p,y-depth-.076,1.95,.11,.39,0xdef6ff,T.light,[1,0],true)
      tile.lights.push({p,y:y-depth-.31,kind:'strip'})
    }
  }
  if(court)lanternCourt(tile,f,routes)
  if(k.floating){
    const p=lerp(a,f.p[2],.5)
    if(!tile.owns(p))return
    for(const s of [-1,1]){
      m.box(add(p,[1,0],s*(x*.5-.76)),-.44,1.49,y+.18,z-.39,0x23505c,T.metal)
      for(const r of [-1,1]){
        const leg=add(add(p,[1,0],s*(x*.5+.39)),[0,1],r*(z*.5-1.6))
        upright(tile,leg,-1,y+1.7,.176,0x383c35,T.metal)
        m.pole(leg,y+.22,.23,.264,0xdfab52,T.enamel)
        m.beam(at(leg,y+.39),at(add(leg,[1,0],-s*1.1),y+.1),.045,0xfbe9bf,T.cloth,5)
      }
    }
  }
  if(k.posts||k.platform){
    for(let i=0;i<=Math.ceil(x/11);i++)for(let j=0;j<=Math.ceil(z/11);j++){
      const p=[a[0]+.76+i*(x-1.52)/Math.ceil(x/11),a[1]+.76+j*(z-1.52)/Math.ceil(z/11)]
      const base=tile.relief.height(...p)
      if(!tile.owns(p)||base>y-.54||crossing(routes,p,base-1,y-.95,.7))continue
      upright(tile,p,base-.8,y-.17,k.timber?.265:.48,k.timber?0x76503b:0x958c80,k.timber?T.wood:T.concrete)
    }
  }
}
