import {Color,DynamicDrawUsage,InstancedMesh,Object3D} from 'three'
import {VehicleHull} from './vehicle-contact.js'
import {geometry} from './actors.js'
import {add,clamp,dist,dist2,lerp,mix,random,scale} from './geo.js'
import {Batch,T} from './mesh.js'

// Degenerate only the affected triangles. The index ranges stay stable
// when multiple panels break before the GPU receives the next update.
function erase(mesh,first,len){
  if(!len)return
  const a=mesh.geometry.index
  a.array.fill(0,first,first+len)
  a.addUpdateRange(first,len)
  a.needsUpdate=true
}
export function syncBreaks(t){
  const list=t.d.breakage
  if(!list||t.missing===list.length)return
  for(let i=t.missing||0;i<list.length;i++){
    const [,,a,n,b,m]=list[i].s.span
    erase(t.base,a,n)
    if(t.near)erase(t.near,b,m)
  }
  t.missing=list.length
}

// All major pieces land in the same positions when returning to the site.
// The small splinters and leaves only need to exist while they are moving.
function scatter(e,space){
  const {s,out,axis,speed,seed}=e,r=random(seed)
  const [material,paint]=s.span,bush=material==='hedge'
  const push=Math.min(8.42,.85+speed*.217)
  const n=material==='picket'?Math.max(3,Math.round(dist(s.a,s.b)/.176)):0
  const bearing=-Math.atan2(axis[1],axis[0])
  const fragments=[]
  function board(u,h,w,d,b,standing,tone,chaff=false){
    const p=lerp(s.a,s.b,u),a=r(.52,1.23)*push,side=(u-.5)*3.17+r(-1.9,1.9)
    const y0=(space.get(p)?space.height(p):s.y)+h
    const launch=r(1.72,3.64)+a*(chaff?.58:.45),time=(launch+Math.sqrt(launch*launch+19.62*h))/9.81
    const q=add(add(p,out,time*a),axis,time*side)
    const end=lerp(p,q,space.cast(p,y0,q,y0,.015,e.car,true))
    const ground=space.get(end)?space.height(end):s.y
    const y1=ground+d*.5+r(.004,.024)
    const flight=clamp((launch+Math.sqrt(Math.max(0,launch*launch+19.62*(y0-y1))))/9.81,.21,1.59)
    fragments.push({p,end,y0,y1,flight,w,d,b,chaff,
      yaw:bearing,spin:r(-3.1,3.1),flips:(r()<.5?1:-1)*Math.PI*r.int(1,3),pitch:standing?1.57:0,
      color:scale(tone,r(.77,1.15))})
  }
  if(!bush){
    board(.29,.32,.51*dist(s.a,s.b),.058,.096,false,paint)
    board(.8,.356,.37*dist(s.a,s.b),.044,.087,false,paint)
    board(.5,s.fence-.151,.63*dist(s.a,s.b),.051,.102,false,paint)
    board(.963,s.fence*.51,s.fence*.96,.111,.111,true,paint)
    for(let i=0;i<n;i++)board((i+.5)/n,s.fence*.54,s.fence*r(.56,.94),.033,.119,true,paint)
  }else for(let i=0;i<8;i++)board(r(),r(.24,.76),r(.23,.41),.043,.049,true,i%2?paint:0x624b28)
  for(let i=0;i<(bush?37:17);i++)
    board(r(),r(.26,.86),r(.041,.189),.017,r(.023,bush?.113:.047),false,bush||i%2?paint:0xeab16f,true)
  return fragments
}

const limit=296
export class RoadDebris{
  constructor(view){
    const batch=new Batch()
    batch.box([0,0],-.5,1,1,1,0xffffff,T.wood,[1,0],true)
    const mesh=this.mesh=new InstancedMesh(geometry(batch.bake()),view.trimMat,limit)
    mesh.layers.enable(1);mesh.layers.enable(2)
    this.color=new Color()
    this.pivot=new Object3D()
    mesh.setColorAt(0,this.color)
    mesh.instanceColor.setUsage(DynamicDrawUsage)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.visible=mesh.frustumCulled=false
    const valve=new Batch()
    valve.pole([0,0],-.089,.206,.143,0x4c4540,T.metal,12)
    valve.pole([0,0],.09,.059,.217,0x983e2b,T.metal,14)
    valve.pole([0,0],.142,.016,.145,0x252e32,T.metal,14)
    for(let j=0;j<6;j++)valve.pole([.183*Math.cos(j*1.047),.183*Math.sin(j*1.047)],.141,.041,.021,0xb9af91,T.metal,6)
    this.valves=new InstancedMesh(geometry(valve.bake()),view.trimMat,12)
    this.valves.instanceMatrix.setUsage(DynamicDrawUsage)
    this.valves.visible=this.valves.frustumCulled=false
    view.scene.add(this.valves)
    this.close=[]
    view.scene.add(mesh)
  }
  sync(g,origin){
    const list=this.close,m=this.mesh,obj=this.pivot
    list.length=0
    const caps=this.valves
    this.omitted=this.skippedSites=this.valvesOmitted=0
    const nearby=this.nearby??=[]
    caps.count=0
    for(const tile of g.space.sectors.values()){
      if(tile.valves)for(const o of tile.valves){
        if(dist2(g.p,o.p)<=42**2)nearby.push(o)
      }
      if(tile.breakage)for(const e of tile.breakage){
        e.distance=dist2(g.p,e.s.a)
        if(e.distance<61**2)list.push(e)
      }
    }
    if(nearby.length>12)nearby.sort((a,b)=>dist2(a.p,g.p)-dist2(b.p,g.p))
    for(const o of nearby){
      if(caps.count>=12){this.valvesOmitted++;continue}
      obj.matrix.makeTranslation(o.p[0]-origin[0],o.y,o.p[1]-origin[1])
      obj.matrix.elements[15]=2
      caps.setMatrixAt(caps.count++,obj.matrix)
    }
    nearby.length=0
    caps.visible=caps.count>0
    if(caps.visible)caps.instanceMatrix.needsUpdate=true
    list.sort((a,b)=>a.distance-b.distance)
    let i=0
    for(const e of list){
      if(i>=limit){this.skippedSites++;continue}
      const age=g.time-e.at
      const pieces=e.pieces??=scatter(e,g.space)
      const car=age<1.91&&e.car&&g.vehicles[e.car]
      const hull=car&&!car.tumble?new VehicleHull(car,null,0):null
      for(const f of pieces){
        if(f.chaff&&age>f.flight+.25)continue
        if(i>=limit){this.omitted++;continue}
        const t=clamp(age/f.flight),turn=t*(1.93-.93*t)
        const a=clamp((age-f.flight)/.284)
        const bounce=a===0||a===1?0:Math.sin(a*Math.PI)*.079
        const y=mix(f.y0,f.y1,t)+4.905*f.flight*f.flight*t*(1-t)+bounce
        const lift=mix(f.pitch,0,t)+f.flips*turn+bounce*2.11
        const x=mix(f.p[0],f.end[0],t),z=mix(f.p[1],f.end[1],t),bearing=f.yaw+turn*f.spin
        let correction=0
        if(hull&&t<1){
          const ax=Math.cos(bearing)*Math.cos(lift),ay=Math.sin(lift),az=-Math.sin(bearing)*Math.cos(lift)
          const r=.5*Math.max(f.d,f.b)+.048,n=f.w>.23?2:0
          for(let j=-n;j<=n;j++){
            const h=f.w*j*.25
            correction=Math.max(correction,hull.clearance(x+h*ax,y+h*ay,z+h*az,r))
          }
        }
        obj.position.set(x-origin[0],y+correction,z-origin[1])
        obj.rotation.set(0,bearing,lift,'YXZ')
        obj.scale.set(f.w,f.d,f.b)
        if(f.chaff)obj.scale.multiplyScalar(1-a)
        obj.updateMatrix()
        obj.matrix.elements[15]=2
        m.setMatrixAt(i,obj.matrix)
        const c=f.color
        m.setColorAt(i++,this.color.setRGB((c>>16)/255,((c>>8)&255)/255,(c&255)/255))
      }
    }
    m.visible=i>0;m.count=i
    if(i)for(const a of [m.instanceMatrix,m.instanceColor]){
      a.clearUpdateRanges()
      a.addUpdateRange(0,i*a.itemSize)
      a.needsUpdate=true
    }
  }
}
