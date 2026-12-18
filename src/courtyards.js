import {basis,boxMid,clamp,dir,dist,dist2,dot,hash,hits,inShape,normal,pad,polygon,random,rect,segDist2,sub,unit,water,width} from './geo.js'

// A market can span several sectors, including sectors managed by different
// workers. Choose its centre, axis and complete layout from the Elsewhere
// block and its surroundings. Only ownership of the finished pieces is local.
function keepClear(t,kind){
  if(t.tunnel||t.boundary)return -1
  if(kind==='point')return t.entrance?3.4:t.amenity||t.highway||t.man_made||t.historic||t.natural==='tree'?1.9:-1
  if(kind==='line')return t.highway||t.waterway||t.railway||t.aeroway?width(t)*.5+1.65:t.barrier||t.power?1.2:-1
  return t.building?2.85:water(t)||t.leisure||t.amenity||t.man_made||t.aeroway||t['area:highway']?1.8:-1
}
function edgeDistance(p,ring,closed,limit){
  for(let j=closed?0:1,i=closed?ring.length-1:0;j<ring.length;i=j++){
    limit=Math.min(limit,segDist2(p,ring[i],ring[j]))
  }
  return limit
}
function freeSpace(area,fs){
  const range=pad(area.box,26),obstacles=[]
  for(const feature of fs){
    if(feature.id===area.id||!hits(range,feature.box))continue
    let f=feature,margin=keepClear(f.tags,f.kind)
    // The entrance pin is the first tread. Reserve the whole rotated
    // stair and forecourt before placing planters, stalls or gate piers.
    const s=feature.underworld?.station
    if(s){
      const u=unit(sub(s.centre,s.entry)),q=basis(s.entry,u)
      f=polygon(feature.id,rect(q(3,1),u,11,5),{})
      margin=0
    }
    if(margin>=0)obstacles.push({f,margin,x:f.box[0]-margin,z:f.box[1]-margin,X:f.box[2]+margin,Z:f.box[3]+margin})
  }
  return function radius(p,limit=80,min=0){
    if(!inShape(p,area))return 0
    let d=edgeDistance(p,area.p,true,(limit+3)**2)
    if(area.holes)for(const h of area.holes)d=edgeDistance(p,h,true,d)
    let room=Math.sqrt(d)-3
    if(room<min)return 0
    for(let i=0;i<obstacles.length;i++){
      const o=obstacles[i]
      if(p[0]<o.x-room||p[1]<o.z-room||p[0]>o.X+room||p[1]>o.Z+room)continue
      const {f,margin}=o,r=room+margin
      const polygon=f.kind==='area'
      if(polygon&&inShape(p,f))return 0
      let e=f.kind==='point'?dist2(p,f.p[0]):edgeDistance(p,f.p,polygon,r*r)
      if(f.holes)for(const h of f.holes)e=edgeDistance(p,h,true,e)
      if(e<r*r)room=Math.sqrt(e)-margin
      if(room<min)return 0
    }
    return room
  }
}
function centre(area,radius){
  const [x,y,X,Y]=area.box,mid=boxMid(area.box)
  let best=mid,room=radius(mid),score=room
  function tryPoint(p){
    const bias=dist(p,mid)*.027
    const r=radius(p,80,score+bias)
    if(r-bias>score){best=p;room=r;score=r-bias}
  }
  for(let a=x+10;a<X-9;a+=6)for(let b=y+10;b<Y-9;b+=6)tryPoint([a,b])
  if(room<8)return
  for(const step of [2,.65]){
    const c=best
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)tryPoint([c[0]+step*i,c[1]+step*j])
  }
  if(room>=10.5)return {p:best,room}
}
function axis(area){
  let u=[1,0],length=0
  for(let i=0;i<area.p.length;i++){
    const a=area.p[i],b=area.p[(i+1)%area.p.length],s=dist2(a,b)
    if(s>length){length=s;u=unit(sub(b,a))}
  }
  return u
}
const sellers=['grocery','florist','bakery','books','coffee','clothes','electronics','hardware']
export function courtPlan(area,fs,seed){
  const radius=freeSpace(area,fs),focus=centre(area,radius)
  if(!focus)return
  const {p,room}=focus,id=area.id+'/square',r=random(hash(id,seed)),u=axis(area),v=normal(u),q=basis(p,u)
  const nodes=[],retail=area.tags.landuse==='retail',big=room>=25
  const market=retail||r()<.3,tower=big&&market
  const kind=tower?'clock':market?'fountain':'garden'
  const theme=r.int(0,3)
  const insert=(type,x,z,extent,face=u,options={})=>{
    const a=q(x,z)
    if(radius(a,extent+.01,extent)<extent)return
    if(nodes.some(o=>dist2(a,o.p)<(o.r+extent+1.4)**2))return
    const node={id:id+'/'+type+'/'+nodes.length,type,p:a,u:face,r:extent,...options}
    nodes.push(node)
    return node
  }
  insert(kind,0,0,big?5.4:3.45)
  const range=Math.max(...area.p.map(a=>Math.abs(dot(u,sub(a,p)))))
  const cross=Math.max(...area.p.map(a=>Math.abs(dot(v,sub(a,p)))))
  // Groups of two or three facing traders, separated by generous passages
  // to the surrounding shops. Keep both axes of the square open.
  const row=clamp(room*.45,8,17),aisle=clamp(room*.24,5.9,9)
  const stock=sellers.slice(),first=r.int(0,stock.length-1)
  let trade=first
  for(const side of [-1,1])for(const end of [-1,1]){
    const face=side>0?u:[-u[0],-u[1]]
    const count=big?r.int(2,3):room<17?1:2
    for(let i=0;i<count;i++){
      const x=end*(aisle+i*7.65)
      if(!market&&i===1)continue
      if(market){
        const seller=stock[trade%stock.length]
        if(insert('stall',x,side*row,3.1,face,{seller,row:side,group:end}))trade++
      }else insert('pergola',x,side*row,3.45,face)
    }
    if(big&&market)insert('cafe',end*(aisle+count*7.65+1.1),side*row,3.8,face)
    if(big)insert('garden',end*aisle,side*5.85,2.95,face,{low:true})
  }
  for(const sign of [-1,1]){
    const end=sign<0?v:[-v[0],-v[1]]
    for(let x=16;x<Math.min(range,69);x+=12.6){
      for(const z of [-5.6,5.6])insert(x<17?'cafe':'garden',sign*x,z,3.4,end,{low:x>17&&r()<.5})
    }
  }
  // Irregular blocks have spare crescents around the organised centre.
  // Fit small islands of shade there, leaving breaks to walk or drive in.
  for(const side of [-1,1]){
    const face=side===1?u:[-u[0],-u[1]]
    for(let z=row+(big?10:8.2);z<Math.min(cross,64);z+=11.8){
      for(let x=5.6;x<range&&nodes.length<47;x+=11.3){
        for(const end of [-1,1]){
          const style=r(),a=x+r(-.8,.8),b=z+r(-.73,.73)
          const type=style<.19?'cafe':style<.36?'pergola':'garden'
          insert(type,end*a,side*b,3.4,face)
        }
      }
    }
  }
  for(let i=0;i<90&&nodes.length<52;i++){
    const x=r(-range,range),z=r(-cross,cross)
    if(Math.abs(x)<5.2||Math.abs(z)<5.2)continue
    const a=q(x,z),look=unit(sub(p,a))
    const face=dir(Math.atan2(look[1],look[0])+Math.PI/2)
    insert('island',x,z,1.85,face)
  }
  if(nodes.length<2&&room<13)return
  return {id,area,p,u,room,theme,nodes,kind}
}
// A gate crosses the free space between facing merchants. Both pier
// footprints must leave room to get round them. Check the arch as well
// so a street, a tree or a utility line never passes through the vault.
export function gateSites(plan,fs){
  const {nodes,p,u,area}=plan
  const stalls=nodes.filter(o=>o.type==='stall')
  const gates=[]
  if(stalls.length<3)return gates
  const radius=freeSpace(area,fs),q=basis(p,u)
  for(const end of [-1,1]){
    const far=Math.max(...stalls.map(o=>dot(u,sub(o.p,p))*end))
    if(far<5)continue
    for(let x=far+5.25;x>=8.5;x-=1.25){
      const centre=q(x*end,0)
      const free=[-3.41,0,3.41].every(z=>{
        const a=q(x*end,z),space=z?1.86:2.39
        return radius(a,space+.01,space)>=space&&nodes.every(n=>dist2(a,n.p)>(n.r+space+1.04)**2)
      })
      if(!free)continue
      const flanks=[-1,1].filter(side=>{
        const a=q(x*end,side*5.686)
        return radius(a,2.05,2.04)>=2.04&&nodes.every(n=>dist2(a,n.p)>(n.r+3.08)**2)
      })
      gates.push({p:centre,u:normal(u),end,flanks,id:plan.id+'/gate/'+end})
      break
    }
  }
  return gates
}
export function courtyards(fs,region,seed,box){
  const plans=region.courts??=new Map(),result=[]
  for(const f of fs){
    if(f.kind!=='area'||!['commercial','retail'].includes(f.tags.landuse)||!hits(box,f.box))continue
    const w=f.box[2]-f.box[0],h=f.box[3]-f.box[1]
    if(Math.min(w,h)<34||Math.max(w,h)>236)continue
    if(!plans.has(f.id))plans.set(f.id,courtPlan(f,region.fs,seed))
    const plan=plans.get(f.id)
    if(plan)result.push(plan)
  }
  return result
}
