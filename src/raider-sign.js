import {Batch,T} from './mesh.js'
import {roll} from './geo.js'
import {holdoutId} from './raider-sites.js'

// Reuse the world's lighting and timber finish. The lettering is made of
// individual paint strokes so there is no canvas, font or texture upload.
const letters={
  K:[[0,0,0,1],[0,.45,1,1],[.26,.59,1,0]],
  E:[[0,0,0,1],[0,1,1,1],[0,.51,.82,.51],[0,0,1,0]],
  P:[[0,0,0,1],[0,1,.94,1],[.94,1,.94,.46],[.94,.46,0,.46]],
  O:[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],
  U:[[0,0,0,1],[0,0,1,0],[1,0,1,1]],
  T:[[.49,0,.49,1],[0,1,1,1]]
}
export function signBatch(){
  const m=new Batch()
  const timber=0x623e2a,paint=0xadefeb
  m.box([0,0],-.188,1.175,.376,.042,timber,T.woodwork,[1,0],true)
  m.panel([0,.022],[1,0],-.172,1.127,.337,0xb7311d,T.woodwork)
  const stroke=(ax,ay,bx,by,w,c,z=.026)=>{
    const dx=bx-ax,dy=by-ay,k=w*.5/Math.hypot(dx,dy)
    const x=-dy*k,y=dx*k
    const end=(a,b,q)=>[a+x*q,b+y*q,z]
    m.quad(end(ax-dx*k,ay-dy*k,-1),end(bx+dx*k,by+dy*k,-1),
      end(bx+dx*k,by+dy*k,1),end(ax-dx*k,ay-dy*k,1),c)
  }
  for(const side of [-1,1]){
    const y=side*.138
    stroke(-.535,y,.532,y+.002,.009,0xf5c37e)
    for(const end of [-1,1]){
      m.box([end*.552,.024],y-.012,.026,.026,.012,0x222523,T.metal)
      m.box([end*.552,.031],y-.009,.015,.015,.006,paint,T.metal)
    }
  }
  let x=-.478
  for(const [i,ch] of [...'KEEP OUT'].entries()){
    if(ch===' '){x+=.05;continue}
    const y=-.094+roll(i,42)*.014
    for(const [a,b,c,d] of letters[ch])
      stroke(x+.086*a+.006*b,y+.181*b,x+.086*c+.006*d,y+.181*d,.029,0xffedca)
    x+=.136
  }
  // Distress the edges more than the letters. Preserve the silhouette
  // under mip loss and at night with only the doorway lamp for light.
  for(let j=0;j<45;j++){
    const x=roll(j,31)-.5,y=(j%2?1:-1)*(.123+roll(j,34)*.045)
    stroke(x,y,x+roll(j,38)*.048,y+.002,roll(j,26)*.008+.002,j%3?timber:0xe28849,.029)
  }
  return m.bake()
}

// Remote seats only have actor poses. Never reveal an empty, unvisited
// home from the deterministic site list, or leave a sign after clearance.
export function raidDoors(g,held){
  held.clear()
  if(g.mode==='survival'&&g.raids)for(const a of g.raids.actors.values()){
    if(a.hp>0&&a.role!=='driver')held.add(a.group)
  }
  return held
}

export function syncWarningSign(door,held,seed,create){
  const f=door.f
  const active=held.size&&!f.store&&!f.metro&&!f.pocket&&!f.roller&&
    held.has(door.holdout??=holdoutId(f.id,seed))
  if(!active){
    if(door.sign)door.sign.visible=false
    return
  }
  if(!door.sign){
    const child=door.sign=create()
    const side=door.inward<0?-1:1
    child.position.set(f.w*.5,1.71,.086*side)
    child.rotation.set(0,side<0?Math.PI:0,.074)
    child.scale.x=Math.min(1,f.w/1.27)
    child.matrixAutoUpdate=false
    child.updateMatrix()
    door.mesh.add(child)
  }
  door.sign.visible=true
}
