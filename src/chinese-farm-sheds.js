import {at,hash} from './geo.js'
import {T} from './surfaces.js'
import {withFarmNotice} from './chinese-farms.js'

const sides=[-1,1],stone=0x67696a,iron=0x3c4647
const yards=[
  {c:0x938879,tex:T.brick,trim:0x5b3526,roof:0x4f514e,skin:T.greyTile},
  {c:0xaa674d,tex:T.brick,trim:0x335766,roof:0x336681,skin:T.seam,steel:true},
  {c:0xe1dbc9,tex:T.limewash,trim:0x43312a,roof:0x495455,skin:T.greyTile,stepped:true}
]

// These plain outbuildings still have a usable slab and sometimes a
// rooftop cooler. Build the parapet outward from the edge of that slab.
function coping(k,finish){
  const {w,d,block}=k,{steel,stepped,c,tex,trim,roof,skin}=finish
  const cap=steel?.068:.127,drop=steel?.118:.228
  for(const s of sides){
    const x=s*(w*.5+.109),z=s*(d*.5+.1)
    block(0,z,-drop,w,.226,drop+.06,steel?0xcac2ac:trim,steel?T.precast:T.wood)
    block(0,z+s*.047,.06,w,.314,cap,roof,skin)
    block(x,0,-drop,.231,d+.638,drop+.194,c,tex)
    const n=stepped?5:1,length=(d+.638)/n
    for(let i=0;i<n;i++){
      const h=stepped?.207*(2-Math.abs(i-2)):0
      const p=(i-(n-1)*.5)*length
      if(h)block(x,p,.194,.231,length,h,c,tex)
      block(x,p,.194+h,.317,length,cap,roof,skin)
    }
  }
}

// Centre a small gabled rain hood on the original loading lintel. The
// frame stands entirely outside the building, above the opening and its
// sheet metal drip tray. Preserve the existing entrance, lock and leaf.
function hood(k,finish,barn){
  const {d,n,pt,section,block}=k,{trim,roof,skin,steel,stepped}=finish
  const edge=barn?3.274:2.193,depth=barn?1.172:.973
  const z=-d*.5,front=z-depth
  const spring=steel?-.496:-.428
  const ridge=steel?-.235:stepped?.414:.228
  const profile=steel?[[-edge,spring],[0,ridge],[edge,spring]]:
    [[-edge,spring+.071],[-edge*.71,spring],[0,ridge],[edge*.71,spring],[edge,spring+.071]]
  for(let j=1;j<profile.length;j++){
    const [a,h]=profile[j-1],[b,t]=profile[j]
    section(0,z-depth*.5,depth,[[a,h-.113],[a,h],[b,t],[b,t-.113]],roof,skin,roof,steel?T.metal:T.clay)
  }
  block(0,z-depth*.5,ridge-.061,steel?.163:.216,depth+.086,steel?.089:.182,roof,steel?T.metal:T.clay)
  if(!n)return
  const post=steel?T.metal:T.woodwork
  const beam=(x,z,h,x2,z2,h2,r)=>n.beam(pt(x,z,h),pt(x2,z2,h2),r,trim,post,4,r,true)
  const b=(x,p,h,W,D,H,c=trim)=>n.box(k.q(x,p),k.top+h,W,H,D,c,post,k.u,true)
  const line=front+.091,outer=edge*.71
  b(0,line,-.769,edge*1.83,.168,.174)
  b(0,line,-.621,.169,.172,ridge+.551)
  for(const s of sides){
    const x=outer*s
    b(x,z-depth*.5,-.708,.156,depth,.19)
    b(x,z-.079,-1.072,.154,.168,.498)
    beam(x,z-.11,-.995,x,line+.039,-.659,.069)
    beam(x,line,-.547,0,line,ridge-.085,.066)
    if(!steel){
      beam(x*.418,line,-.624,0,line,-.172,.056)
      b(x,front+.064,-.706,.292,.188,.129)
    }
  }
}

function front(tile,f,hall,w){
  const {q,u,y,top,len,front,mid,dw,cols,windows}=w
  const {trim,steel,stepped}=hall.finish,m=tile.base,n=tile.near
  const post=steel?T.precast:T.woodwork,c=steel?0xd2c8b5:trim
  const base=(a,b)=>m.box(q((a+b)*.5,.048),y-.027,b-a,.528,.123,stone,T.brick,u,true)
  if(front){
    base(0,mid-dw*.5-.115)
    base(mid+dw*.5+.115,len)
  }else base(0,len)
  for(let i=0;i<=cols;i++){
    const x=i===0?.129:i===cols?len-.129:i*len/cols
    if(front&&Math.abs(x-mid)<dw*.5+.417||windows.some(o=>Math.abs(x-o.x)<o.w*.5+.245))continue
    m.box(q(x,.082),y+.184,.172,top-y-.273,.183,c,post,u,true)
    n.box(q(x,.105),y+.009,.29,.439,.247,stone,T.dressedStone,u,true)
    n.box(q(x,.117),top-.414,.322,.196,.288,c,post,u,true)
  }
  for(const {x,w:width,base,h} of windows){
    const a=base+h+.192,span=width*(stepped?.68:.843)
    n.box(q(x,.137),base-.133,width+.246,.128,.282,stone,T.dressedStone,u,true)
    n.box(q(x,.102),base+h+.02,width+.251,.134,.216,c,post,u,true)
    if(stepped){
      for(const side of sides)n.panel(q(x+side*span*.262,.064),u,a,span*.473,.312,iron,T.fret,2,1)
    }else n.panel(q(x,.073),u,a,span,.282,iron,T.louver,1,1)
    n.box(q(x,.12),a+.321,span+.143,.079,.262,trim,steel?T.metal:T.wood,u,true)
  }
  if(!front)return
  for(const s of sides){
    const x=mid+s*(dw*.5+.097)
    n.box(q(x,.147),y+.014,.156,2.477,.139,c,post,u,true)
    n.box(q(x,.166),y+.031,.181,.346,.158,stone,T.dressedStone,u,true)
    n.beam(at(q(x,.17),y+2.169),at(q(x,.627),y+2.541),.042,trim,steel?T.metal:T.wood,4)
  }
}

export function chineseFarmShed(f,frame,city){
  const finish=yards[hash(f.id,city.key)%yards.length]
  const model={draw(k){
    coping(k,finish)
    hood(k,finish,f.tags.building==='barn')
  }}
  return withFarmNotice({...frame,rise:0,finish,model,front})
}
