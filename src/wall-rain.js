import {at,scale} from './geo.js'
import {T} from './mesh.js'

// Place a narrow trace behind a real outlet, with a dark scalloped foot
// on the exposed foundation. The local road or yard may be graded.
export function runoff(tile,wall,x,head,drop,foundation,barrel=false){
  const {q,u,len,y,front,mid,dw,bay}=wall,n=tile.near
  const side=x<len*.5?1:-1
  const plain=foundation==='plain',z=plain?.029:.072
  const raised=foundation==='piers'||foundation==='posts'
  const lip=y+(plain?.39:foundation==='bank'?.48:foundation==='raft'?.12:.29)
  const floor=tile.h(q(x,z))
  const top=raised?y:Math.max(floor,lip)
  if(head>top+.24){
    const height=head-top
    n.panel(q(x,.009),u,top,.188,height,0x525140,T.grime,1,.42,0,.08)
    n.panel(q(x+side*.088,.012),u,top,.059,height*.71,0x615c42,T.grime,1,.37,0,.044)
  }
  if(barrel)return
  const p=q(x+side*.078,drop)
  n.drape(tile,p,u,.015,.42,Math.min(.474,drop*1.66),0x554c34,T.grime)
  if(raised||lip<=floor+.043)return
  const limit=front?Math.abs(x-mid)-dw*.5-.167:len
  const garage=bay?Math.abs(x-mid-bay.offset)-bay.w*.5-.15:len
  const reach=Math.min(.627,limit,garage)
  if(reach<.162)return
  const point=(s,h)=>{
    const p=q(x+side*s,z),b=tile.h(p)
    return [at(p,b-.026),at(p,Math.min(lip-.029,b+h))]
  }
  let [a,b]=point(-.09,.044)
  const wet=0x514a3e
  for(const [s,h] of [[.02,.245],[.28,.169],[.47,.213],[.78,.089],[1,.032]]){
    const [c,d]=point(s*reach,h)
    if(b[1]>a[1]&&d[1]>c[1])n.quad(a,c,d,b,scale(wet,.9+s*.21),T.concrete,.19,.22)
    a=c
    b=d
  }
}

// Ordinary houses use a rolled fascia and a shoe close to the ground.
// Keep the two elbows inside the end pier and out of the garage bay.
export function wallPipe(tile,wall){
  const {q,len,front,mid,dw,bay,top,levels,dy}=wall,n=tile.near
  const clear=x=>!front||Math.abs(x-mid)>dw*.5+.31&&(!bay||Math.abs(x-mid-bay.offset)>bay.w*.5+.27)
  const x=clear(.137)?.137:len-.137
  if(!clear(x))return
  const p=q(x,.149),toe=q(x,.364),ground=tile.h(toe),low=ground+.212,high=top-.291
  if(high-low<.41)return
  n.pole(p,low,high-low,.055,0x434440,T.metal,7)
  n.pole(p,high-.044,.185,.06,0x333634,T.metal,7,.134)
  n.beam(at(p,high+.118),at(q(x,.231),top-.141),.066,0x343630,T.metal,6)
  for(let j=0;j<Math.min(levels,7);j++){
    const y=low+j*dy+.162
    if(y>high-.094)break
    n.pole(p,y,.056,.073,0x313532,T.metal,7)
    n.beam(at(q(x),y+.024),at(p,y+.024),.019,0x41413d,T.metal,4)
  }
  n.beam(at(p,low),at(toe,ground+.069),.057,0x343630,T.metal,7)
  runoff(tile,wall,x,high,.364,'plain')
}
