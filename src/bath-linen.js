import {T} from './mesh.js'
import {hash,random,scale} from './geo.js'
import {fittingFrame,ivory,steel} from './fitting-tools.js'

// Gathers open from the neck of the hanging towel into a heavier hem.
// Keep the same seam all the way down the ribbon, including its two bands.
function hanging(g,x,z,width,h,c){
  const {m,pt}=g,n=m.lightDetail?4:10
  const rows=[[0,1,.02],[.049,1,.02],[.067,1,.02],[.081,1,.02],[.114,1,.02],
              [.56,.84,.016],[.84,.38,.009],[.965,.236,.004]]
  let last
  for(const [H,W,D] of rows){
    const edge=[]
    for(let i=0;i<=n;i++){
      const a=i/n-.5,sag=(Math.cos(i*1.7)*.012+.097*a*a)*(1-H)
      const point=pt(x+a*width*W,z+(i%2?.92:-1)*D,h-.96+H+sag)
      edge.push(point)
      if(!last||!i)continue
      const tone=H===.067||H===.114?ivory:c
      m.quad(last[i-1],last[i],point,edge[i-1],scale(tone,i%2?.91:1.058),T.knit,.139,H)
    }
    last=edge
  }
}

export function bathLinen(m,f,y,style,brief={}){
  const g=fittingFrame(m,f,y),{rod,flat,box,face}=g
  const wall=-f.d/2+.071,tx=-f.w*.245,cx=f.w*.228,z=wall+.069,h=1.434
  const r=random(hash('linen',f.stack??f.shower?.stack??brief.seed??0))
  const towel=r.pick([style.spot,style.ink,0x717d76,0xbb7653,0x78969f,0x9a6c62])
  const bar=m.n
  if(m.dense){
    rod(tx-.213,z,h,tx+.213,z,h,.011,steel)
    for(const a of [-.201,.201])rod(tx+a,wall,h,tx+a,z,h,.012,steel)
  }else{
    for(const a of [-.203,.203]){
      rod(tx+a,wall,h,tx+a,z,h,.013,steel,T.metal)
      rod(tx+a,wall,h,tx+a,wall+.018,h,.034,steel,T.metal,8,.023,true)
    }
    rod(tx-.216,z,h,tx+.216,z,h,.012,steel,T.metal,7,.012,true)
  }
  m.observe?.(bar,'towelBar')
  const hand=m.n,w=r(.244,.301),x=tx+r(-.025,.025)
  if(!m.lightDetail){
    // The back flap, folded top and shorter front flap drape over the rail.
    box(x,z-.017,h-.389,w,.391,.012,scale(towel,.81),T.knit)
    g.cushion(x,z,h-.012,w,.035,.057,towel,T.knit,0,.016)
  }
  box(x,z+.014,h-.325,w,.337,.018,towel,T.knit)
  for(const a of [.27,.294])face(x,z+.024,h-a,w,.012,ivory,T.cloth)
  m.observe?.(hand,'handTowel')
  if(m.lightDetail)return

  // Only hang a full towel where there is a clear strip beside the mirror.
  const left=tx+.218,right=cx-.344,gap=right-left
  if(gap>.211){
    const mid=(left+right)/2,height=r(1.826,1.878)
    const hook=m.n
    rod(mid,wall,height,mid,wall+.022,height,.04,steel,T.metal,10,.034,true)
    rod(mid,wall+.015,height,mid,z+.012,height-.008,.011,steel,T.metal,7)
    rod(mid,z+.012,height-.008,mid,z+.033,height+.029,.011,steel,T.metal,7,.015,true)
    m.observe?.(hook,'bathroomHook')
    const bath=m.n
    hanging(g,mid,z,Math.min(.331,gap-.015),height,towel)
    m.observe?.(bath,'bathTowel')
  }
  if(f.shower||f.type!=='bath'||f.w<1.65)return
  const mat=m.n,Z=f.d/2+.324
  flat(cx,Z,.013,.8,.5,scale(towel,.58),T.knit)
  flat(cx,Z,.015,.78,.481,towel,T.knit)
  for(const side of [-1,1]){
    for(const a of [.318,.348])flat(cx+side*a,Z,.018,.014,.472,ivory,T.cloth)
    for(let i=-9;i<=9;i++)flat(cx+side*.392,Z+i*.024,.017,.016,.011,ivory,T.cloth)
  }
  m.observe?.(mat,'bathMat')
}
