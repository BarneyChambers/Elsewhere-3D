import {at,hash,scale} from './geo.js'
import {T} from './surfaces.js'
import {cityAt} from './regions.js'
import {timberPaint} from './russian-verges.js'
import {solidRuns} from './russian-timber.js'
import {gardenStore} from './russian-garden-sheds.js'

const iron=0x303637,stone=0x797974
const roofMetal=[0x4c6161,0x5d686d,0x824834,0x43635e]

function workshop(kind,seed,block){
  const wood=kind==='timber',panel=kind==='estate'
  const paint=wood?timberPaint(block,seed):panel?0x376171:0x784838
  const pale=wood?0xe6d5a9:panel?0xc7c7ba:0xded3b4
  const stock=wood?0x915b36:panel?0x95998e:0x9f5e43
  const skin=wood?T.siding:panel?T.precast:T.brick
  return {wood,panel,paint,pale,stock,skin,dark:scale(paint,.51),roof:roofMetal[(seed>>>6)%4]}
}

// Keep the walkable flat deck and its original plant. A folded metal
// edge laps the upper course on all four walls, mitred at the corners.
function coping(k,t){
  const {pt,w,d,face}=k
  const rim=t.wood?.297:t.panel?.139:.201
  const ring=(z,h)=>{
    const a=w*.5+z,b=d*.5+z
    return [pt(a,-b,h),pt(-a,-b,h),pt(-a,b,h),pt(a,b,h)]
  }
  const wall=ring(0,-.174),lo=ring(rim,-.174),hi=ring(rim,-.056),fold=ring(0,.048)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    face(lo[i],lo[j],hi[j],hi[i],t.wood?t.paint:t.pale,t.wood?T.woodwork:T.metal)
    face(hi[i],hi[j],fold[j],fold[i],t.roof,T.seam)
    if(k.m)face(wall[i],wall[j],lo[j],lo[i],t.dark,T.wood)
  }
  if(t.wood||t.panel)return
  // Raised brick end walls with a small zinc saddle on the centre step.
  for(const s of [-1,1]){
    const x=s*(w*.5+.035)
    k.block(x,0,-.219,.25,d+.186,.369,t.stock,T.brick)
    k.block(x,0,.15,.279,d+.245,.083,t.roof,T.metal)
    k.block(x,0,.233,.228,d*.571,.231,t.stock,T.brick)
    k.block(x,0,.464,.267,d*.607,.084,t.roof,T.metal)
  }
}

function opening(tile,w,t,o){
  const {q,u}=w,{x,w:b,base,h}=o
  const m=tile.base,n=tile.near,edge=t.wood?t.pale:t.panel?t.paint:t.pale
  for(const s of [-1,1]){
    const r=x+s*(b*.5+.071)
    m.panel(q(r,.152),u,base-.086,.122,h+.181,edge,T.woodwork)
    n.panel(q(r,.166),u,base+.052,.037,h-.09,t.dark,T.metal)
    n.wall(q(r-s*.06,.054),q(r-s*.06,.152),base,h,t.paint,T.wood)
  }
  const head=base+h+.014
  m.box(q(x,.105),base-.129,b+.362,.116,.258,t.wood?t.paint:stone,t.wood?T.wood:T.slab,u,true)
  m.panel(q(x,.174),u,head,b+.344,.142,edge,T.woodwork)
  n.flat(q(x,.096),u,head,b+.334,.174,t.dark,T.metal)
  n.panel(q(x,.185),u,head+.107,b+.498,.087,t.paint,T.metal)
  if(t.wood){
    for(const s of [-1,1])n.panel(q(x+s*b*.412,.181),u,base-.284,.094,.181,t.pale,T.wood)
  }else if(!t.panel){
    for(let i=-4;i<=4;i++)n.panel(q(x+i*.268,.121),u,head+.215,.218,.164,t.pale,T.brick)
  }
}

function canopy(tile,w,t){
  const {q,u,y,dw,mid,flip}=w,m=tile.base,n=tile.near
  const x=dw*.5+.488,depth=t.wood?.962:.879
  const p=(r,h,d)=>at(q(mid+r,d),y+h)
  const rise=t.wood?.42:t.panel?0:.134
  for(const s of [-1,1]){
    const jamb=mid+s*(dw*.5+.114)
    m.panel(q(jamb,.221),u,y+.027,.183,2.526,t.paint,T.woodwork)
    n.panel(q(jamb,.227),u,y+.131,.045,2.314,t.pale,T.enamel)
    const r=s*x
    m.quad(p(r,2.683,.018),p(r,2.683,depth),p(0,2.683+rise,depth),p(0,2.683+rise,.018),t.roof,T.seam)
    m.quad(p(r,2.572,depth),p(0,2.572+rise,depth),p(0,2.683+rise,depth),p(r,2.683,depth),t.paint,T.metal)
    if(rise)m.tri(p(r,2.572,depth-.016),p(0,2.572+rise,depth-.016),p(0,2.572,depth-.016),t.stock,t.skin)
    n.beam(p(r*.839,2.152,.072),p(r*.839,2.593,depth-.068),.058,t.dark,t.wood?T.wood:T.metal,4)
    n.beam(p(r,2.634,depth+.012),p(0,2.634+rise,depth+.012),.024,t.pale,T.woodwork,4)
    if(!t.wood){
      const l=mid+s*2.094
      m.box(q(l,.044),y+2.147,.874,.384,.134,t.pale,T.slab,u)
      m.panel(q(l,.124),u,y+2.18,.782,.308,iron,T.louver)
      for(let i=0;i<3;i++)n.panel(q(l,.141),u,y+2.211+i*.094,.777,.022,t.paint,T.metal)
    }
  }
  const label=mid+1.673
  m.box(q(label,.127),y+1.468,.952,.303,.147,t.pale,T.metal,u)
  tile.label(q(label,.212),u,y+1.491,.91,.259,'ИНВЕНТАРЬ',t.paint,flip,{ink:t.pale})
}

function front(tile,f,hall,w,name,door){
  const {q,u,y,top,len,mid,front}=w,t=hall.workshop
  const m=tile.base,n=tile.near
  for(const [l,r] of solidRuns(w,false)){
    const base=Math.min(y-.12,tile.h(q(l)),tile.h(q(r)))-.072
    m.wall(q(l,.085),q(r,.085),base,y+.371-base,stone,T.slab)
    n.wall(q(l,.11),q(r,.11),y+.336,.062,t.dark,T.metal)
  }
  for(const [l,r] of solidRuns(w,true)){
    if(r-l<.51)continue
    const edge=Math.abs(l)<.01?.129:len-.129
    m.panel(q(edge,.132),u,y+.357,.205,top-y-.56,t.wood?t.paint:t.pale,t.wood?T.woodwork:T.slab)
    if(t.wood){
      const a=l+.212,b=r-.212
      if(b-a>.65){
        const p=(x,h)=>at(q(x,.094),y+h)
        const low=l<mid||l===0
        n.quad(p(a,low?.547:2.283),p(b,low?2.283:.547),p(b,low?2.419:.683),p(a,low?.683:2.419),t.paint,T.wood)
      }
    }else if(t.panel){
      for(let i=1;i<=2;i++){
        const x=l+(r-l)*i/3
        n.panel(q(x,.036),u,y+.431,.037,top-y-.774,t.dark,T.metal)
      }
    }else for(let i=0;i<7;i++)
      n.panel(q(edge,.144),u,y+.468+i*.383,.233,.161,t.stock,T.brick)
  }
  for(const o of w.windows)opening(tile,w,t,o)
  if(t.wood){
    const count=Math.floor(len/.85)
    for(let i=0;i<count;i++)
      n.box(q(len*(i+.5)/count,.106),top-.288,.117,.114,.316,t.pale,T.wood,u)
  }else if(t.panel)m.panel(q(len*.5,.047),u,top-.436,len,.22,t.paint,T.enamel)
  else m.panel(q(len*.5,.113),u,top-.354,len,.144,t.pale,T.brick)
  if(!front)return
  canopy(tile,w,t)
  if(door)door.shedLeaf=t.wood?'river':t.panel?'baltic':'oxide'
}

function block(world,f,plan,frame,city){
  const seed=hash(f.id+'/shed',world.s),wood=city.family==='timber'||!city.large&&seed%3===1
  const t=workshop(wood?'timber':seed%3?'perimeter':'estate',seed,hash(f.id,city.key))
  const finish={c:t.stock,tex:t.skin,trim:t.pale}
  plan.finish={colour:t.roof,skin:T.seam}
  return {...frame,rise:0,finish,front,workshop:t,model:{draw:k=>coping(k,t)}}
}

function garden(tile,g,p,u,y,quarter){
  const kind=quarter.form==='walkup'?'estate':quarter.district
  const key=cityAt(tile.world,g.id,p)?.key??tile.seed
  const seed=hash(g.id+'/facade',tile.seed),block=hash(g.id.split('/lot')[0],key)
  gardenStore(tile,p,u,y,workshop(kind,seed,block))
}

export const russianSheds={block,garden}
