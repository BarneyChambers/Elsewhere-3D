import {Batch,BatchLayout,STRIDE,T,norm} from './mesh.js'
import {add,at,dir,normal,unit,scale,dist2,hash,roll,random,inside,pad,hits,inShape,segDist2,water,width} from './geo.js'
import {riverSample} from './riverbed.js'
import {cropSpace,onApron,plantingArea,plantedInside} from './flora.js'
import {fieldAxis,fieldCode} from './furrows.js'

// A broad leaf bends away from the vein. Use one indexed strip with
// lighter ridges and darker edges, so the blade reads from either side.
function leaf(m,p,u,y,length,lift,drop,width,colour){
  const v=normal(u)
  const node=(t,offset,h,shade)=>{
    const q=add(add(p,u,length*t),v,width*offset)
    const n=norm([(t-.45)*u[0]+.48*v[0]*offset,1,(t-.45)*u[1]+.48*v[1]*offset])
    return m.vertex(at(q,y+h),n,t,offset*.5+.5,T.solid,scale(colour,shade))
  }
  const k=node(0,0,0,.62)
  node(.36,-.73,lift*.69,.88)
  node(.37,0,lift*.77,1.19)
  node(.34,.68,lift*.69,.79)
  node(.72,-1,lift-.034,.94)
  node(.75,.06,lift,1.23)
  node(.69,.92,lift-.04,.88)
  node(1,.17,lift-drop,.96)
  m.indices.push(k,k+1,k+2,k,k+2,k+3,
    k+1,k+4,k+5,k+1,k+5,k+2,k+2,k+5,k+6,k+2,k+6,k+3,
    k+4,k+7,k+5,k+5,k+7,k+6)
}

// Bake once per variety. A handful of differences in seed heads and
// leaf angles survive the much larger variation in scale and heading.
const stands=new Map()
function stand(grain,variant){
  const key=variant+(grain?16:0)
  if(stands.has(key))return stands.get(key)
  const r=random(key+3517),m=new Batch(),n=new Batch(),p=[0,0],y=0
  const hue=grain?r.pick([0xe2b557,0xb7994c,0xe4c67b]):r.pick([0x758e36,0x658334,0x7f994c])
  const h=grain?r(.71,.94):r(.48,.66)
  if(!grain){
    for(let j=0;j<11;j++){
      const d=dir(j*2.4),rad=j/10
      const reach=r(.16,.26)+rad*.31,lift=h*(1.12-rad*.54)
      leaf(j%2?n:m,add(p,d,.015),d,y-.032,reach,lift,r(.018,.09)+.157*rad,.068+.084*rad,scale(hue,r(.76,1.11)))
    }
  }else{
    for(let j=0;j<17;j++){
      const d=dir(j*2.4),v=normal(d),b=add(p,d,.086)
      const top=add(b,d,r(.115,.329)),base=at(b,y-.034)
      const level=y+h*r(.73,1.08)
      const tip=add(top,d,r(.022,.083))
      const seed=r.pick([0xfce295,0xffdb86,0xffce65,0xf2b85a])
      const g=j<5?m:n
      g.tri(base,at(add(top,v,-.012),level),at(add(top,v,.012),level),hue)
      const end=at(tip,level+r(.146,.228))
      // Rounded heads read against both sky and stubble. Keep the
      // narrow side of the ear, even when viewed down the row.
      const q=add(top,d,.028)
      const k=g.vertex(at(top,level-.022),[0,1,0],0,0,T.solid,scale(seed,.64))
      const node=(axis,w,light)=>{
        const pos=at(add(q,axis,w),level+.072)
        const sign=Math.sign(w)
        g.vertex(pos,norm([axis[0]*sign,.74,axis[1]*sign]),.5,.5,T.solid,scale(seed,light))
      }
      node(v,-.035,.96)
      node(d,.026,1.07)
      node(v,.035,.98)
      g.vertex(end,[0,1,0],.5,1,T.solid,seed)
      g.indices.push(k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+2,k+4,k+3)
      if(j%2){
        const bend=at(add(b,d,.107),y+h*.42)
        n.tri(base,at(add(b,v,.03),y+.036),bend,hue)
        n.tri(bend,at(add(top,v,.058),level-.2),at(add(tip,v,.24),level-.115),scale(hue,1.23))
      }
    }
  }
  const data={base:m.bake(),near:n.bake(),h,hue}
  stands.set(key,data)
  return data
}

// Stream into the same batches as the stubble. Layout-only passes
// still advance the exact offsets of every following piece of scenery.
function plantMesh(m,mesh,p,y,x,z,size){
  const {data,indices}=mesh,count=data.length/STRIDE
  if(m instanceof BatchLayout){
    m.n+=count
    m.indices.length+=indices.length
    return
  }
  const base=m.n,offset=m.reserve(count),dest=m.page
  const ox=p[0]-m.origin[0],oz=p[1]-m.origin[1]
  dest.set(data,offset)
  for(let i=0;i<data.length;i+=STRIDE){
    const k=i+offset
    dest[k]=ox+size*(x*data[i]-z*data[i+2])
    dest[k+1]=y+size*data[i+1]
    dest[k+2]=oz+size*(z*data[i]+x*data[i+2])
    dest[k+3]=x*data[i+3]-z*data[i+5]
    dest[k+5]=z*data[i+3]+x*data[i+5]
  }
  for(let i=0;i<indices.length;i++)m.indices.push(base+indices[i])
}

// Keep crop IDs, positions, yields and regrowth. Seat the three outer
// fans independently on the sampled slope around each harvest point.
function plants(tile,p,u,grain,r){
  const crop=stand(grain,r.int(0,15)),angle=r(0,Math.PI*2)
  const x=Math.cos(angle),z=Math.sin(angle),size=r(.89,1.04),y=tile.h(p)
  plantMesh(tile.base,crop.base,p,y,x,z,size)
  plantMesh(tile.near,crop.near,p,y,x,z,size)
  const {h,hue}=crop
  // Leave an airy fan of light, uneven ears above the shorter stubble.
  // Background stalks survive the near-mesh cutoff.
  for(let i=0;i<3;i++){
    const x=add(p,u,r(-.071,.071)+.236*(i-1))
    tile.base.panel(x,dir(i*2.4),tile.h(x)-.04,r(.57,.76),h*size*r(.71,1.03),scale(hue,1.36),T.weeds)
  }
  tile.shadows.push([p,.47,.32,Math.atan2(u[1],u[0])])
}

// A roll sits across the cut row. Short strips on its exposed faces
// follow the winding of the straw inside each wrap.
function bale(tile,p,u,r){
  const m=tile.base,n=tile.near,y=tile.h(p)
  const radius=r(.437,.566),half=r(.526,.756),v=normal(u)
  const colour=r.pick([0xcf9f54,0xe0ba79,0xbe9652,0xd3b16a])
  const mid=y+radius-.057,axis=x=>at(add(p,u,x),mid)
  m.beam(axis(-half),axis(half),radius,colour,T.wood,12)
  const cord=r.pick([0x61432a,0x708071,0x867645])
  for(const s of [-1,1]){
    const x=s*half*.65
    n.beam(axis(x-.017),axis(x+.017),radius+.009,cord,T.cloth,12,radius+.009,false)
    const centre=add(p,u,s*half)
    const point=(a,w,lift=.004)=>at(add(add(centre,v,Math.cos(a)*w),u,s*lift),mid+Math.sin(a)*w)
    // Separate end grain from the curved shoulders so its normals stay flat.
    const core=at(centre,mid)
    for(let k=0;k<12;k++){
      const a=k*Math.PI/6
      m.tri(core,point(a,radius,0),point(a+Math.PI/6,radius,0),scale(colour,1.09),T.wood)
      const x=point(a,radius*.91,.006)
      const end=point(a+.046,radius*r(1,1.076),.047)
      n.tri(x,end,point(a+.044,radius*.945),scale(colour,1.28))
    }
    let prev,edge
    for(let i=0;i<=21;i++){
      const a=i*.645,w=radius*(.067+.039*i)
      const l=point(a,w),h=point(a,w+.027)
      if(i)n.quad(prev,edge,h,l,scale(colour,.694),T.wood)
      prev=l;edge=h
    }
  }
  tile.obstacle(p,u,half*2,radius*1.76,y-.114,radius*2+.057)
  tile.shadows.push([p,half*1.88,radius*1.62,Math.atan2(u[1],u[0])])
}

// Two forked pairs hold up a runner crop. Only the canes occupy walking
// space. Raised leaves are part of the same batch as the other crops.
function frame(tile,p,u,r){
  const m=tile.base,n=tile.near,y=tile.h(p),v=normal(u)
  const half=r(.98,1.23),h=r(1.46,1.82),wood=r.pick([0xb89463,0x937348,0xa48a60])
  const pt=(x,z,l)=>at(add(add(p,u,x),v,z),y+l)
  m.beam(pt(-half-.12,0,h),pt(half+.14,0,h),.03,wood,T.wood,5,.023,true)
  for(const x of [-half,half]){
    for(const s of [-1,1]){
      const foot=pt(x,s*.43,-.11)
      m.beam(foot,pt(x,-s*.06,h+.18),.033,wood,T.wood,5,.022,true)
      const q=add(add(p,u,x),v,s*.43)
      tile.solid(q,add(p,u,x),y-.11,h+.25,null,.043)
    }
    const tie=add(p,u,x)
    n.pole(tie,y+h-.035,.077,.066,0x6c573e,T.cloth,6)
  }
  for(let j=-2;j<=2;j++){
    const x=j*half*.41,s=j%2?1:-1
    const reach=r(.47,1),colour=r.pick([0x8a9a4a,0x839153,0x697f34])
    m.beam(pt(x,s*.27,-.07),pt(x,0,h),.012,0x7a7847,T.wood,3)
    for(let i=0;i<10*reach;i++){
      const a=.105+i*.094,z=s*.27*(1-a),mid=(h+.07)*a-.07
      const joint=pt(x,z,mid)
      const axis=unit(add([(i%2?-1:1)*u[0],(i%2?-1:1)*u[1]],v,s*r(-.5,1.4)))
      const stem=add(add(p,u,x),v,z)
      leaf(m,stem,axis,y+mid,r(.18,.302),r(.047,.142),r(.052,.165),r(.067,.128),scale(colour,r(.76,1.13)))
      if(i>2&&i%3===0){
        const bud=pt(x,z+s*.05,mid-.152)
        n.tri(joint,pt(x+.034,z,mid),bud,0xd0d66b)
        n.tri(bud,pt(x-.033,z+s*.056,mid-.182),pt(x+.02,z+s*.083,mid-.193),0xffeed7)
      }
    }
  }
  tile.shadows.push([p,half*1.48,.49,Math.atan2(u[1],u[0])])
}

// Only the section of a long river or path within reach of this
// sector can exclude plants. Keep the actual endpoints for distances,
// and retain the whole ring crossing test for water and building areas.
function reservations(tile){
  const parcels=[],edges=[],points=[]
  for(const f of tile.fs){
    const t=f.tags,area=f.kind==='area'
    if(area){
      if(!(t.building||t.amenity||water(t)||t.aeroway||t.railway||t.leisure||
        f.polder||f.hydro||f.waterscape||f.delta||f.yard||f.propertyId||
        t.natural==='wetland'||t.highway||t['area:highway']))continue
    }else if(f.kind==='line'){
      if(t.tunnel)continue
    }else{
      points.push(f.p[0])
      continue
    }
    const radius=area?0:width(t)*.5
    const box=pad(tile.box,radius+1.75)
    if(!hits(f.box,box))continue
    if(area)parcels.push({f,shape:plantingArea(f,box)})
    let a=area?f.p.at(-1):f.p[0]
    for(let i=area?0:1;i<f.p.length;i++){
      const b=f.p[i]
      if(Math.max(a[0],b[0])>=box[0]&&Math.min(a[0],b[0])<=box[2]&&
         Math.max(a[1],b[1])>=box[1]&&Math.min(a[1],b[1])<=box[3])edges.push({a,b,radius,f})
      a=b
    }
  }
  return (p,field,margin)=>{
    for(const {f,shape} of parcels)if(f!==field&&plantedInside(p,shape))return true
    for(const {f,a,b,radius} of edges)if(f!==field&&segDist2(p,a,b)<(radius+margin)**2)return true
    for(const q of points)if(dist2(q,p)<margin*margin)return true
    return false
  }
}

function clearSite(tile,reserved,p,f,margin,id){
  const large=!id
  if(large&&(!inside(p,pad(tile.box,-7))||!cropSpace(tile,p,6,margin)||onApron(tile,p,margin)))return false
  if(tile.riverRows.length){
    const sample=riverSample(tile.riverRows,...p)
    if(sample&&sample.gap<margin+3)return false
  }
  if(large){
    const y=tile.h(p)
    for(const x of [-1.3,0,1.3])for(const z of [-1.3,0,1.3]){
      const q=[p[0]+x,p[1]+z]
      if(!inShape(q,f)||Math.abs(tile.h(q)-y)>.052)return false
    }
  }
  if(reserved(p,f,margin))return false
  if(tile.solids.some(s=>segDist2(p,s.a,s.b)<(margin+(s.r||0))**2))return false
  for(const list of [tile.vehicles,tile.wrecks,tile.scenery,tile.doors,tile.fixtures,tile.spawns,tile.containers]){
    if(list.some(o=>(large||o.id!==id)&&dist2(p,o.p)<(margin+(large?2:.65))**2))return false
  }
  return true
}

export function harvest(tile){
  if(!tile.harvest)return
  const sites=[],reserved=reservations(tile)
  let plot,code,u
  for(const {p,f,id} of tile.harvest){
    if(plot!==f){
      plot=f
      code=fieldCode(f,tile.seed)
      u=normal(unit(fieldAxis(code)))
    }
    const seed=hash(id+'/crop',tile.seed),r=random(seed)
    if(clearSite(tile,reserved,p,f,.608,id))plants(tile,p,u,code<120,r)
    // Plan the larger pieces from a reproducible subset of the same
    // locations, even when only one mesh batch is resident.
    const grain=code<120
    if(roll(seed,38)<(grain?.55:.28))sites.push({seed,f,p:add(p,u,4.1),u,grain})
  }
  const placed=[]
  for(const {seed,f,p,u,grain} of sites.sort((a,b)=>a.seed-b.seed)){
    if(placed.length===7)break
    if(placed.some(q=>dist2(p,q)<14*14)||!clearSite(tile,reserved,p,f,1.75))continue
    const build=grain?bale:frame
    build(tile,p,u,random(seed+718))
    placed.push(p)
  }
}
