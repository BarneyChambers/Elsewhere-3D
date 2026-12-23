import {T} from './mesh.js'
import {at,basis,clamp,scale} from './geo.js'
import {storeType} from './regional-signs.js'

const brass=0xc59148
const tiles=[0x185085,0x11666e,0x153660,0x265579,0x20695a]
const dyes=[0x831b24,0x28405b,0x742827,0x773044,0x136058]
const sail=[0xcf9e6d,0xbf773f,0xe8c695,0xe2b679,0xecce9d,0xb45639]

// Keep the arch reveal and the lantern shade as short strips in the
// existing opaque batches. No per-building lights, materials or textures.
export const archProfile=[[1,0],[1.02,.18],[.968,.388],[.84,.58],[.639,.75],[.37,.892],[0,1]]
const grille=[[1,0],[.5,.866],[-.5,.866],[-1,0],[-.5,-.866],[.5,-.866],[1,0]]
export function hangingLamp(tile,p,u,y,size=1){
  const m=tile.base,n=tile.near
  const r=.137*size,bronze=0x71432a
  m.pole(p,y+.117*size,.283*size,r*.78,0xe69332,T.light,6,r*.857,false)
  m.pole(p,y+.406*size,.136*size,r*1.27,bronze,T.brass,6,r*.18,false)
  n.pole(p,y,.121*size,r*.12,brass,T.brass,6,r*1.036,false)
  n.pole(p,y+.391*size,.042*size,r*1.238,brass,T.brass,6,r*1.238,false)
  const q=basis(p,u)
  let prev=q(r*1.064,0)
  for(let i=1;i<grille.length;i++){
    const corner=q(grille[i][0]*r*1.064,grille[i][1]*r*1.064)
    n.wall(prev,corner,y+.113*size,.298*size,bronze,T.screen,1,2)
    prev=corner
  }
}
export function blossoms(n,q,u,x,z,y,w,h){
  n.panel(q(x,z),u,y-h,w,h,0x445326,T.ivy)
  const sign=Math.sign(z)
  n.panel(q(x,z+sign*.046),u,y-h*.62,w*1.1,h*.73,0x68742d,T.ivy)
  for(let i=0;i<13;i++){
    const j=(i*3)%7
    const a=q(x+(j*.085-.29)*w,z+sign*(.093+.009*i))
    n.panel(a,u,y-h*(.057+.061*i),w*(.147+.039*(j%4)),h*(.076+.018*(i%4)),i%2?0xea2266:0xa6103a,T.leaf)
  }
}

// The door itself remains a rectangle. All the arch masonry and its
// carved timber fanlight begin at the real 2.37 m lintel.
function doorway(tile,a,w){
  const {y,q,u,mid:x,dw,dy,store,open}=w,{ink,trim,pattern:{entrance:k}}=a
  const m=tile.base,n=tile.near
  const half=dw*.5,r=half+.045,base=y+2.375
  const rise=Math.min(Math.max(.28,dy-1.75),store?.653:.759+.09*k),stone=scale(trim,.93)
  const face=k===1?tiles[a.variant]:stone
  for(const s of [-1,1]){
    const post=x+s*(half+.107)
    m.box(q(post,.135),y,.192,2.399,.247,stone,T.ashlar,u)
    n.box(q(post,.242),y+.06,.133,2.268,.13,face,k===1?T.azulejo:T.ashlar,u)
    n.box(q(post,.221),y+2.204,.241,.171,.275,trim,T.ashlar,u,true)
    for(let i=0;i<archProfile.length-1;i++){
      const p=(j,d,z)=>{
        const [dx,h]=archProfile[j]
        return at(q(x+dx*s*(r+d),z),base+(rise+d)*h)
      }
      const tone=i%2&&k===2?0x985937:stone
      m.tri(at(q(x,.254),base),p(i,0,.254),p(i+1,0,.254),ink,T.wood)
      m.quad(p(i,0,.353),p(i+1,0,.353),p(i+1,.171,.353),p(i,.171,.353),tone,T.ashlar,.32,.19)
      n.quad(p(i,0,.25),p(i+1,0,.25),p(i+1,0,.353),p(i,0,.353),scale(stone,.78),T.ashlar)
      n.quad(p(i,.171,.353),p(i+1,.171,.353),p(i+1,.171,.04),p(i,.171,.04),tone,T.plaster)
    }
  }
  n.panel(q(x,.263),u,base,r*1.5,rise*.581,scale(ink,1.79),T.screen,6,3)
  if(!open||store)return
  const sign=a.variant%2?-1:1
  const lx=x+sign*(half+.117)
  m.box(q(lx,.367),y+2.252,.066,.058,.426,ink,T.wood,u)
  hangingLamp(tile,q(lx,.55),u,y+1.79,.88)
}

function shopShade(tile,a,w){
  const {q,u,len,y,front,mid,dy,flip,title}=w,{ink,variant,seed}=a
  const m=tile.base,n=tile.near
  const x=len*.5,d=.885+.175*variant,h=y+clamp(dy+.04,3.093,3.33)
  const cloth=sail[(seed>>>6)%sail.length],bays=Math.ceil(len/3.6)
  const timber=variant===0
  for(let k=0;k<=bays;k++){
    const px=.07+(len-.14)*k/bays
    m.beam(at(q(px,.04),h-.172),at(q(px,d+.111),h-.498),.058,ink,T.wood,4)
    if(!k||k===bays)n.beam(at(q(px,.07),h-.789),at(q(px,d*.8),h-.423),.049,ink,T.wood,4)
    if(k===bays)continue
    const r=.07+(len-.14)*(k+1)/bays
    for(let j=0;j<3;j++){
      const sheet=(x,t)=>at(q(x,t*d),h-.026-.407*t-(timber?0:.127*4*t*(1-t)))
      m.quad(sheet(px,j/3),sheet(r,j/3),sheet(r,(j+1)/3),sheet(px,(j+1)/3),timber?ink:cloth,timber?T.wood:T.cloth,2,.55)
    }
    m.panel(q((px+r)*.5,d+.023),u,h-.598,r-px,.179,timber?ink:cloth,timber?T.screen:T.cloth,10,1)
    if(k===0||k===bays-1)hangingLamp(tile,q(k===0?px+.18:r-.18,d-.041),u,h-1.095,1.091)
  }
  const type=storeType('ar',w.type,seed)
  const text=title||type
  const span=Math.min(len-.28,clamp(text.length*.284+.997,3.03,6.68))
  const centre=front?clamp(mid,span*.5+.14,len-span*.5-.14):x
  const paint=dyes[(seed>>>11)%dyes.length]
  m.box(q(centre,d+.11),h-.626,span,.557,.141,ink,T.wood,u,true)
  n.panel(q(centre,d+.186),u,h-.607,span-.047,.514,brass,T.brass)
  const options={rtl:true,ink:0xffdc9e}
  if(w.chain)options.local=text
  tile.label?.(q(centre,d+.197),u,h-.574,span-.123,.449,w.chain||text,paint,flip,options)
  if(front&&w.address){
    tile.label?.(q(mid,.38),u,y+2.371,w.dw+.117,.163,w.address,0x2c4957,flip,{rtl:true,ink:0xf1dbab})
  }
}

export function medinaWall(tile,a,w){
  const {top,len,q,u,open,front,store,cols}=w,{c,trim,ink,pattern:{crown:k,columns,tier}}=a
  const m=tile.base,n=tile.near,show=front||w.plaza||w.facing>.72
  const lift=(w.pitched?.643:.269)+k*.094
  m.box(q(len*.5,0),top-.162,len+.098,lift+.164,.285,c,T.limewash,u)
  m.box(q(len*.5,.013),top+lift-.064,len+.156,.132,.36,trim,T.ashlar,u)
  if(open){
    const tone=tiles[(a.block>>>7)%tiles.length]
    if(k===2||k===4||k===7){
      const count=Math.min(23,Math.ceil(len/(k===4?.891:1.247)))
      for(let i=0;i<count;i++){
        const p=q((i+.5)*len/count,0)
        m.box(p,top+lift+.053,len/count*.623,.244+tier*.065,.289,c,T.ashlar,u)
        if(show&&k===2)n.box(p,top+lift+.27+tier*.065,len/count*.416,.134,.285,trim,T.ashlar,u)
      }
    }
    if((columns===2||columns===5)&&len>4.99){
      m.panel(q(len*.5,.149),u,top+lift-.426,len,.272,tone,T.azulejo,Math.ceil(len*3),1)
    }else{
      n.panel(q(len*.5,.151),u,top+lift-.207,len,.091,scale(trim,.793),T.ashlar,len*.47,.096)
    }
    if(show){
      const posts=Math.min(22,3+Math.floor(cols*1.39)+columns)
      for(let i=0;i<posts;i++){
        const x=(i+.5)*len/posts
        n.box(q(x,.189),top-.152,.122,.154,.366,ink,T.wood,u,true)
      }
    }
    if(store&&show&&!w.dock)shopShade(tile,a,w)
  }
  if(front)doorway(tile,a,w)
}

// The mashrabiya is suspended from the floor beam. The centre of a
// window stays open and the lower panes can still shatter or be patched.
function oriel(tile,a,w,x,width,height,y){
  const {q,u}=w,{ink,pattern:{balcony,windows}}=a
  const m=tile.base,n=tile.near
  const d=.421+balcony*.064,span=width+.213,low=y-.29,high=y+height+.184
  const mid=q(x,d*.5),edge=scale(ink,1.29),motif=windows%2?T.screen:T.fret
  m.box(mid,low-.112,span+.196,.135,d+.196,ink,T.wood,u,true)
  m.box(mid,high-.102,span+.262,.122,d+.316,ink,T.wood,u,true)
  for(const side of [-1,1]){
    const xx=x+side*(span*.5-.048),foot=q(xx,d)
    m.wall(q(xx,.02),foot,low,high-low,ink,T.screen,3,8)
    m.box(foot,low,.123,high-low,.117,edge,T.wood,u)
    n.beam(at(q(xx,.1),low-.449),at(q(xx,d-.043),low-.087),.063,ink,T.wood,4)
  }
  m.panel(q(x,d),u,low,span,.713,ink,motif,7,3)
  m.panel(q(x,d),u,high-.421,span,.379,ink,T.screen,8,2)
  for(const yy of [low+.109,low+.711,high-.463]){
    n.box(q(x,d+.014),yy,span+.073,.073,.141,edge,T.wood,u,true)
  }
  if(windows===2||windows===3){
    n.panel(q(x,d+.091),u,low-.041,span*.63,.836,dyes[a.seed%dyes.length],T.rug)
  }else if(windows===4)n.panel(q(x,d+.061),u,high-.246,span,.103,brass,T.brass)
  else if(windows===1&&!a.city.frozen)blossoms(n,q,u,x,d+.089,low+.681,span*.79,.797)
}

export function medinaWindow(tile,a,w,k,x,width,height,y,level){
  if(!w.open||level>5||width<.684)return
  const {q,u,front,plaza,cols}=w,{trim,ink,pattern:{balcony,windows,columns,tier}}=a
  const m=tile.base,n=tile.near
  const show=front||plaza||w.facing>.72||Math.abs(w.facing)<.51&&a.pattern.columns%3!==1
  const floor=1+(balcony===7&&w.levels>2?1:0)
  const bay=level===floor&&show&&width>1.04&&balcony!==4&&
    (k===(balcony+columns)%cols||(k+windows)%(2+tier)===0||balcony===2)
  if(bay){
    oriel(tile,a,w,x,width,height,y)
    return
  }
  const top=y+height
  const arched=level&&show&&windows<4
  const tone=arched&&windows===1?tiles[a.variant]:scale(trim,.84)
  if(arched&&top+.452<w.top){
    m.panel(q(x,.113),u,top-.027,width+.224,.397+.041*windows,tone,T.arch)
    n.panel(q(x,.099),u,top,width*.766,.183,ink,T.screen,6,1)
  }else if(level||!w.store)n.panel(q(x,.109),u,top,width+.161,.143,trim,T.ashlar)
  if(level===0||show){
    const z=.187+tier*.026
    n.panel(q(x,z),u,y-.13,width+.243,.134,scale(trim,.931),T.ashlar)
    n.flat(q(x,z*.5),u,y,width+.243,z,trim,T.ashlar)
  }
  if(level&&show&&windows===4)n.panel(q(x,.115),u,top+.021,width+.139,.216,tiles[a.variant],T.azulejo,5,1)
  if(level&&show&&windows===5){
    m.panel(q(x,.162),u,y-.119,width+.239,.378,ink,T.screen,6,2)
    n.box(q(x,.177),y+.251,width+.278,.063,.136,ink,T.wood,u,true)
  }
}

// The widest solid pier is found after cutting all the windows and doors.
// A hanging carpet or a trailing vine can occupy this space without
// creating a second, opaque pane on a broken shop window.
export function medinaDisplay(tile,a,w,holes){
  if(!w.open||!w.front)return false
  const {len,q,u,y,store}=w,{seed,ink,variant}=a
  let start=0,gap=0,centre=0
  const piers=holes.slice()
  if(w.posts?.length){
    for(const [l,r] of w.posts)piers.push({x:(l+r)*.5,w:r-l})
    piers.sort((a,b)=>a.x-b.x)
  }
  piers.push({x:len,w:0})
  for(const hole of piers){
    const r=hole.x-hole.w*.5-(hole.door?.79:.162),width=r-start
    if(width>gap){gap=width;centre=start+width*.5}
    start=Math.max(start,hole.x+hole.w*.5+(hole.door?.78:.16))
  }
  if(gap<.47)return true
  const span=Math.min(1.508,gap-.031)
  const n=tile.near
  if(!a.city.frozen&&(seed%3===1||!store&&variant!==2)){
    blossoms(n,q,u,centre,.131,y+2.631,span,2.263)
  }else if(store||variant===2){
    const h=1.361+.171*variant
    n.box(q(centre,.136),y+2.164,span+.137,.063,.073,ink,T.wood,u)
    n.panel(q(centre,.172),u,y+2.175-h,span,h,dyes[(seed>>>8)%dyes.length],T.rug)
    for(let i=0;i<11;i++){
      n.panel(q(centre+span*((i+.5)/11-.5),.173),u,y+2.089-h,span*.038,.092,0xd6b981,T.cloth)
    }
  }
  return true
}
