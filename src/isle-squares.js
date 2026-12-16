import {add,at,dist,hash,inside,lerp,normal,pad,segDist2} from './geo.js'
import {tree} from './flora.js'
import {T} from './mesh.js'
import {crossing,railing,reserve,signboard,upright} from './isle-craft.js'

const iron=0x334f55,copper=0xb67336,cream=0xe6dcbd,east=[1,0]
function lamp(tile,p,u,y,c){
  const n=tile.near,m=tile.base,v=normal(u),a=add(p,v,1.16)
  upright(tile,p,y-.06,y+5.62,.105,iron,T.metal,6)
  m.pole(p,y,.76,.195,iron,T.metal)
  m.beam(at(p,y+5.46),at(a,y+5.46),.077,iron,T.metal,5)
  n.beam(at(p,y+4.8),at(a,y+5.46),.043,copper,T.brass,5)
  m.box(a,y+5.24,.51,.29,.86,iron,T.metal,u,true)
  m.box(a,y+5.17,.43,.135,.78,0xffe8aa,T.light,u,true)
  m.box(add(p,u,.49),y+2.59,.93,1.96,.06,c,T.cloth,u,true)
  for(const h of [2.59,4.53])n.box(add(p,u,.49),y+h,1.08,.083,.13,cream,T.brass,u)
  for(const s of [-1,1]){
    const q=add(add(p,u,.49),v,s*.034)
    // Mirrored pennants carry the city's pair of rising waves.
    for(const h of [3.07,3.53]){
      const tip=at(q,y+h+.32),base=at(q,y+h+.13)
      for(const sign of [-1,1]){
        const r=add(q,u,.35*sign)
        n.quad(at(r,y+h),at(r,y+h+.19),tip,base,cream,T.cloth)
      }
    }
  }
  tile.lights.push({p:a,y:y+5,kind:'strip'})
}
function seat(tile,p,y,u){
  const m=tile.base,n=tile.near,v=normal(u)
  for(const side of [-1,1])m.box(add(p,u,side*1.28),y,.36,.57,.85,0xaea591,T.ashlar,u)
  for(let k=0;k<4;k++)n.box(add(p,v,(k-1.5)*.17),y+.54,3.33,.092,.157,0x925333,T.wood,u,true)
  tile.obstacle(p,u,3.3,.84,y,.64)
}
// The plan reserves whole blocks and approaches. Distribute furnishings
// only in the remaining strips, in world space before sector ownership.
export function square(tile,f){
  const [l,t,r,b]=f.box,y=f.structure.start,routes=reserve(tile,f)
  const occupied=tile.fs.filter(g=>g.isle&&g!==f&&(g.kind==='point'||g.tags.building||g.isle.role==='wall'||g.isle.platform))
  const clear=(p,r)=>{
    if(crossing(routes,p,y-1,y+7,r))return false
    for(const g of occupied){
      if(!inside(p,pad(g.box,r+(g.isle.role==='parking'?5:g.isle.radius??0))))continue
      if(g.kind==='point'&&g.isle.role==='visit'&&dist(g.p[0],p)>r+2)continue
      if(g.kind==='line'&&!g.p.slice(1).some((v,i)=>segDist2(p,g.p[i],v)<(r+1)**2))continue
      return false
    }
    return Math.abs(tile.h(p)-y)<.2
  }
  const n=Math.max(1,Math.floor((r-l)/11))
  for(const s of [-1,1])for(let j=0;j<n;j++){
    const p=[l+(j+.5)*(r-l)/n,s<0?t+3:b-3]
    if(!tile.owns(p))continue
    const id=f.id+'/'+s+'/'+j,u=[-s,0],item=j%5
    if(item%2===1&&clear(p,1.87)){
      if(tree(tile,p,id,6+hash(id,tile.seed)%4,'garden',true)){
        tile.base.pole(p,y,.55,1.47,0xd0bba3,T.ashlar,10,1.36)
        tile.near.pole(p,y+.55,.045,1.28,0x6b5543,T.gravel,10)
        tile.solid(p,p,y,.57,null,1.37)
      }
    }else if(item===0&&clear(p,2))seat(tile,p,y,u)
    else if(clear(p,1.46))lamp(tile,p,u,y,[0x913c31,0x197876,0xb78026][hash(f.id,tile.seed)%3])
  }
}

// A marker above the head of each public stair is readable from the
// square. Frame the open descent without narrowing its footprint.
export function marketGate(tile,f){
  const p=f.p[0],h=f.structure.start,w=f.isle.width*.5+.38
  if(!tile.owns(p))return
  const m=tile.base
  for(const s of [-1,1]){
    const q=add(p,east,w*s)
    upright(tile,q,h-.26,h+4.5,.159,iron,T.metal)
    m.pole(q,h+4.15,.43,.24,0xffdda2,T.light,8)
    m.box(q,h,.72,.88,.72,0xb9ac9a,T.ashlar)
  }
  m.box(p,h+3.69,2*w+.4,.27,.72,iron,T.metal,east,true)
  signboard(tile,p,east,h+2.81,'MARKET   ↓',0x176962,2*w)
  tile.lights.push({p,y:h+3.4,kind:'strip'})
}

// Leave the entrances to each landing open. The two long edges look
// over the lower workshops, with different coloured lanterns per floor.
export function lanternCourt(tile,f,routes){
  const m=tile.base,n=tile.near,y=f.structure.start
  const ink=[0x1b736a,0xb44f26,0x386089][+f.tags.layer||0]
  for(const edge of [0,2,3]){
    const a=f.p[edge],b=f.p[(edge+1)%4],count=Math.round(dist(a,b)/4)
    for(let i=0;i<count;i++){
      const start=lerp(a,b,i/count),end=lerp(a,b,(i+1)/count),p=lerp(start,end,.5)
      if(!tile.owns(p)||crossing(routes,p,y-1.5,y+1.7,2.13))continue
      const u=edge===3?[0,1]:east
      m.box(p,y-.41,dist(start,end),.61,.47,ink,T.enamel,u,true)
      if(f.isle.posts)railing(tile,start,end,y+.16,y+.16,iron)
      if(i%2||edge===3)continue
      upright(tile,p,y,y+3.74,.096,iron,T.metal,6)
      m.pole(p,y+3.68,.19,.17,copper,T.brass,6)
      const q=add(p,[0,edge===0?1:-1],.85)
      m.beam(at(p,y+3.57),at(q,y+3.57),.058,iron,T.metal)
      m.pole(q,y+2.55,.84,.37,0xffbc67,T.light,8)
      for(const h of [2.48,3.36])n.pole(q,y+h,.094,.42,ink,T.enamel,8)
      n.pole(q,y+3.42,.15,.045,iron,T.metal)
      if(i%4===0)tile.lights.push({p:q,y:y+2.83,kind:'room'})
      const planter=add(p,[0,edge===0?1:-1],2.5)
      if(crossing(routes,planter,y-2,y+2,2.2))continue
      m.box(planter,y,3.5,.68,1.19,0x7b4635,T.brick)
      m.box(planter,y+.65,3.69,.12,1.34,0xe0b47f,T.slab)
      for(let j=-2;j<=2;j++){
        const plant=add(planter,east,.62*j)
        n.pole(plant,y+.7,j%2?1.17:.72,.57,j%2?0x3e6539:0x5e813e,T.leaf,6,.25)
      }
      tile.obstacle(planter,east,3.72,1.35,y,1.57)
    }
  }
}
