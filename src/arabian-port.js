import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {portEaves} from './arabian-port-eaves.js'
import {windowStyles} from './horizon-windows.js'

// The port's projecting rooms (rawashin) run through several floors.
// A paired bay is a single timber enclosure, including its side lights,
// deep seat and upper air grille. Keep all supports on the masonry piers.
const marine=[0x1d5154,0x395d74,0x406d65,0x3c6063,0x1e485c]
const teak=[0x573222,0x6d402a,0x376156,0x744531,0x3a4d4b]
const paints=[0xb15132,0x337278,0x2d4b72,0xb8743c]
const sides=[-1,1]

function screens(a,w){
  const {index,levels,y,dy,top,len,cols,gap}=w
  if(index!==0||levels<2||gap<.796||len<3.57)return []
  const house=a.quarter.form==='merchant',wide=cols>=5
  const step=len/cols,wing=wide&&house?2:1
  const pick=((a.block>>>4)+a.variant)%3,offset=(a.seed>>>7)%2
  let pairs
  if(cols<3)pairs=[[0,cols]]
  else if(house&&a.variant===0&&cols<=5)pairs=[[1,cols-1]]
  else if(pick===1&&wide)pairs=[[0,2],[cols-2,cols]]
  else if(house&&pick===1)pairs=[[0,1],[cols-2,cols]]
  else if(wide&&pick===2){
    const mid=Math.floor((cols-1)/2)
    pairs=[[0,wing],[mid,cols-mid],[cols-wing,cols]]
  }else pairs=[[0,wing],[cols-wing,cols]]
  const wood=(house?teak:marine)[((a.block>>>7)+offset)%5]
  return pairs.map(([first,end],i)=>{
    const l=first*step+.168,r=end*step-.168
    const depth=Math.min(gap-.16,(house?1.117:.811)+.097*((a.variant+i)%3))
    const floor=!house&&levels>4&&i===1&&offset?2:1
    return {first,end,l,r,d:depth,low:y+dy*floor+.132,high:top-.153,wood,floor}
  })
}

function rawshan(tile,a,w,plan,used){
  const {l,r,d,low,high,wood,floor,first,end}=plan
  const {q,u,y,dy,levels,windows}=w,m=tile.base,n=tile.near
  const width=r-l,c=(r+l)/2,shade=scale(wood,.593),rim=scale(wood,1.473)
  const count=levels-floor,step=w.len/w.cols
  const colour=paints[(first+a.variant)%4]
  for(const side of sides){
    const x=side===1?r:l
    m.wall(q(x,.039),q(x,d),low,high-low,wood,T.screen,Math.round(d/.192),count*13)
    m.panel(q(x,d+.013),u,low,.141,high-low,rim,T.woodwork)
    n.panel(q(x,.071),u,low,.126,high-low,shade,T.woodwork)
  }
  // Fit a single cornice to the last floor, with turned timber brackets
  // beneath the lowest seat. The cantilever leaves the shop passage open.
  m.box(q(c,(d+.104)/2),high,width+.207,.153,d+.104,wood,T.wood,u,true)
  m.flat(q(c,d*.5),u,low,width,d,shade,T.boards,width,d)
  for(let k=first;k<=end;k++){
    const x=k===first?l+.105:k===end?r-.105:k*step
    n.beam(at(q(x,.109),low-.46),at(q(x,d-.104),low+.069),.092,wood,T.woodwork,4)
    n.panel(q(x,d+.11),u,high+.029,.166,.092,colour,T.azulejo)
  }
  for(let level=floor;level<levels;level++){
    const line=y+level*dy
    const row=windows.filter(o=>o.level===level&&o.k>=first&&o.k<end)
    if(!row.length)continue
    const base=Math.min(...row.map(o=>o.base)),head=Math.max(...row.map(o=>o.base+o.h))
    const bottom=level===floor?low:line-.053
    const height=level+1===levels?high:line+dy-.053
    // Deep jambs terminate on the exact edges of each sash. Lattice only
    // fills the opaque interval between adjacent windows.
    let x=l
    const infill=right=>{
      const span=right-x
      if(span>.062)m.panel(q((right+x)/2,d),u,base,span,head-base,wood,T.screen,Math.ceil(span/.183),9)
    }
    for(const o of row){
      used.add(o)
      const left=o.x-o.w*.5,right=o.x+o.w*.5
      infill(left)
      for(const s of sides){
        const jamb=o.x+s*o.w*.5
        m.panel(q(jamb+s*.049,d+.009),u,o.base,.098,o.h,rim,T.woodwork)
        n.wall(q(jamb,.056),q(jamb,d),o.base,o.h,shade,T.louver,2,1)
      }
      x=right
      if((a.seed+level*3+o.k)%7===1)n.panel(q(o.x,d+.108),u,base-.525,o.w*.843,.497,colour,T.rug)
    }
    infill(r)
    const repeat=Math.round(width/.206)
    m.panel(q(c,d),u,bottom,width,base-bottom-.019,wood,T.boards,width*.65,.468)
    m.panel(q(c,d),u,head+.008,width,height-head-.008,wood,T.screen,repeat,3)
    m.panel(q(c,d+.037),u,bottom,width+.121,.11,rim,T.woodwork)
    n.panel(q(c,d+.022),u,bottom+.153,width-.127,base-bottom-.316,shade,T.screen,repeat,2)
    n.panel(q(c,d+.047),u,base-.111,width+.172,.094,rim,T.woodwork)
    n.panel(q(c,d+.039),u,head+.014,width+.156,.071,rim,T.woodwork)
    n.flat(q(c,d*.5),u,base-.018,width,d,wood,T.boards,width,d)
    for(const x of [l-.014,r+.014])n.wall(q(x,.017),q(x,d),bottom,.113,rim,T.wood)
  }
}

// Long timber ties divide the light render into courses on both the
// waterside and the service lane. The front receives the heavier cornice.
export function portFace(tile,a,w,f){
  const {q,u,y,top,len,dy,levels,front,gap,pitched}=w,m=tile.base,n=tile.near
  const used=new Set(),stone=scale(a.trim,.937)
  const wood=teak[(a.block>>>6)%teak.length]
  const d=Math.min(gap-.078,front?.329:.157)
  for(let i=1;i<levels;i++){
    const b=y+i*dy
    m.panel(q(len/2,.061),u,b-.087,len-.014,.184,wood,T.woodwork,len*.415,.127)
    n.panel(q(len/2,.069),u,b-.039,len-.012,.085,stone,T.limewash)
  }
  m.panel(q(len/2,d),u,top-.221,len,.199,stone,T.ashlar,len*.388,.088)
  n.flat(q(len/2,d/2),u,top-.221,len,d,scale(wood,.735),T.boards)
  if(!pitched&&(!w.fabric||w.store)){
    m.box(q(len/2,.019),top,len,.593,.191,a.c,T.limewash,u)
    m.box(q(len/2,.019),top+.59,len,.103,.263,stone,T.ashlar,u)
  }
  const seats=screens(a,w)
  for(const plan of seats)rawshan(tile,a,w,plan,used)
  if(w.roof?.rise)portEaves(a,w,f,seats,wood,tile)
  return used
}

export function portOutline(a,w,quad,f,cap){
  const {q,y,dy}=w,seats=screens(a,w)
  if(w.roof?.rise)portEaves(a,w,f,seats,teak[(a.block>>>6)%teak.length],null,quad,cap)
  for(const {l,r,d,low,high,wood,first,end} of seats){
    quad(q(l,d),q(r,d),low,high,wood,6,{
      style:windowStyles.courtyard,seed:a.seed+first,cols:end-first,start:(low-y)/dy,end:(high-y)/dy
    })
    for(const x of [l,r])quad(q(x,.039),q(x,d),low,high,wood)
    quad(q(l-.1035,d+.104),q(r+.1035,d+.104),high,high+.153,scale(wood,1.233))
  }
}
