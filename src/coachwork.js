import * as THREE from 'three'
import {lampBits} from './vehicle-electrics.js'
import {cabinGeometry} from './cabin.js'
import {geometry} from './actors.js'
import {T,Batch} from './mesh.js'
import {TAU,hash} from './geo.js'
import {underbody} from './underbody.js'
import {plates} from './motor-record.js'

import {vehicleFit,carriers} from './vehicle-surface.js'
import {installStyle,setStyle} from './vehicle-style.js'
import {bodyPoint} from './body-style.js'
import {series} from './range.js'
import {springUniforms,springPose,installDamage,setDamage} from './vehicle-finish.js'
export {vehicleFit}
const rubber=0x252826,iron=0x454745,chrome=0x9b9c96
const across=[0,1],front=[0,-1]
function wheel(m,fit,x,side,k){
  const {hub,radius,z}=fit
  const p=(a,b,out)=>[x+a,hub+b,(z+out)*side]
  // Lathe the visible face. Nested capped discs waste triangles behind
  // each other, especially the eight inset holes around the hub.
  const alloy=k===5?0x564d48:k===9?0xc3bca8:k===6?0x666565:0x777977
  const profile=[
    [-.061,radius+.014],[.011,radius+.014,rubber],[.017,radius*.953,rubber],
    [.028,radius*.90,chrome],[.033,radius*.838,chrome],[.034,radius*.757,iron],
    [.052,radius*.727,alloy],[.052,.069,0x8b8982],[.078,.057,iron],[.082,.041,chrome]
  ]
  const fan=(dx,dy,r,at,n,color)=>{
    const point=j=>p(dx+r*Math.cos(j*TAU/n),dy+r*Math.sin(j*TAU/n),at)
    for(let j=1;j<n-1;j++)m.tri(point(0),point(j),point(j+1),color,T.metal)
  }
  const point=(j,[at,r])=>p(r*Math.cos(j*TAU/18),r*Math.sin(j*TAU/18),at)
  for(let i=1;i<profile.length;i++){
    const a=profile[i-1],b=profile[i]
    for(let j=0;j<18;j++)m.quad(point(j,a),point(j+1,a),point(j+1,b),point(j,b),b[2],T.metal)
  }
  fan(0,0,.041,.082,18,chrome)
  if(k===8){
    // Painted whitewall and stamped moon cap.
    const white=(j,s)=>p(Math.cos(j*TAU/18)*s,Math.sin(j*TAU/18)*s,.023)
    for(let j=0;j<18;j++)m.quad(white(j,.198),white(j+1,.198),white(j+1,.253),white(j,.253),0xead9b9,T.solid)
    fan(0,0,.132,.083,12,chrome)
    fan(0,0,.037,.086,9,0x903727)
    return
  }
  const slots=k===4||k===5?5:k===9?10:8
  for(let j=0;j<slots;j++){
    const a=j*TAU/slots,dx=Math.cos(a),dy=Math.sin(a)
    const a1=radius*.561
    fan(a1*dx,a1*dy,slots===5?.042:slots===10?.016:.024,.053,slots===5?5:8,rubber)
    if(j%2===0)fan(.046*dx,.046*dy,.011,.084,6,0xaaa99d)
  }
}
function rear(m,fit,k){
  const [x,h,z,w,l]=fit.lamp,[xp,hp]=fit.plate,[nose,y,at]=fit.nose
  const box=(x,z,y,w,h,d,c,t=T.metal)=>m.box([x,z],y,w,h,d,c,t,across,true)
  // Reflectors, lens dividers and a rubber gasket on each lamp.
  for(const s of [-1,1]){
    if(k===8||k===5){
      // Jewelled taillights recessed in the fins of the cruiser, or
      // paired into the black tail panel on the mid-engined coupe.
      const amber=s===-1?68:69
      const dot=(x,y,z,r,color,t)=>{
        const point=at=>[x+at,y,s*z]
        m.beam(point(.078),point(-.001),r+.012,k===8?chrome:iron,T.metal,12,r+.009)
        m.beam(point(0),point(-.014),r,color,t,12,r*.82,true)
      }
      if(k===8){
        dot(x,h,z,.062,0xb72012,T.tail)
        dot(x+.039,h-.111,z,.031,0xf4a52b,amber)
        dot(x+.041,h-.111,z-.092,.031,0xddd4ba,70)
      }else{
        box(x+.043,s*z,h-.099,w,.193,.098,rubber)
        dot(x-.008,h,z+.068,.069,0xad1711,T.tail)
        dot(x-.008,h,z-.105,.069,0xe39024,amber)
        dot(x-.024,h,z-.105,.031,0xd8d3bd,70)
      }
    }else{
      box(x+.052,s*z,h-l/2-.02,w+.041,l+.04,.137,rubber)
      box(x-.015,s*z,h-l/2,w,l,.024,0x7f160e,T.tail)
      box(x-.03,s*(z+w*.115),h-l/2+.008,w*.62,l*.25,.01,0xd37b26,s===-1?68:69)
      box(x-.03,s*(z-w*.336),h-l/2+.008,w*.239,l*.25,.01,0x9d9e92,70)
      box(x-.037,s*z,h-l/2+l*.33,w,.011,.007,0x322f29)
    }
    if(fit.round||fit.spots){
      const lamp=(z,r,t)=>{
        const c=offset=>[t+offset,y,s*z]
        m.beam(c(fit.spots?-.158:-.077),c(.009),r+.019,chrome,T.metal,12,r+.017)
        m.beam(c(.009),c(.026),r+.006,rubber,T.metal,12,r)
        const rim=i=>[t+.027,y+r*Math.cos(i*TAU/12),s*z+r*Math.sin(i*TAU/12)]
        for(let j=1;j<11;j++)m.tri(rim(0),rim(j),rim(j+1),0xd6d7af,T.headlamp)
      }
      if(fit.round)lamp(at,fit.pair?.071:.092,nose)
      if(fit.pair)lamp(at-.18,.071,nose+.012)
      if(fit.spots)lamp(.275,.08,nose+.139)
    }
    if(!fit.round){
      const wide=k===3?.139:k===9?.188:.23
      box(nose-.034,s*at,y-.081,wide+.044,.156,.141,rubber)
      box(nose+.039,s*at,y-.062,wide,.117,.019,0xc8c9af,T.headlamp)
    }
    box(k===8?2.026:nose+.026,s*(at+(fit.round?0:k===3?.091:.136)),y-(fit.round?.154:.04),fit.round?.099:.036,fit.round?.044:.079,k===8?.115:.046,0xba5f1c,s===-1?68:69)
  }
  for(const [v,y,z0,u] of [[xp,hp,-1,across],[k===8?2.149:k===9?2.2:2.23,fit.lip??.453,1,front]]){
    box(v-z0*.057,0,y-.09,.558,.18,k===9?.236:.163,0x333531)
    m.panel([v+z0*.031,0],u,y-.071,.521,.14,0xffffff,T.plate)
    for(const s of [-1,1])m.panel([v+z0*.034,s*.242],u,y-.007,.012,.013,iron,T.metal)
  }
  if(k===3){
    // Pickup rear screen and protective rack, tie-downs and tailgate catch.
    box(.299,0,1.22,1.323,.035,.046,rubber)
    for(const s of [-1,1]){
      box(.253,s*.218,1.271,.041,.476,.061,iron)
      box(.283,s*.642,1.07,.066,.736,.066,iron)
      m.beam([.18,1.247,.735*s],[-.65,1.107,.735*s],.029,iron,T.metal,6)
      for(const x of [-1.99,-1.24,-.46,.07]){
        box(x,s*.84,.748,.064,.119,.104,iron)
        // Flush hex bolt in the steel plate. Only the outer face shows.
        const cap=i=>[x+.016*Math.cos(i*TAU/6),.824+.016*Math.sin(i*TAU/6),.893*s]
        for(let i=1;i<5;i++)m.tri(cap(0),cap(i),cap(i+1),chrome,T.metal)
      }
      box(-2.199,s*.46,.572,.18,.051,.074,iron)
    }
    box(.28,0,1.773,1.38,.057,.067,iron)
    box(.235,0,1.63,1.35,.026,.04,iron)
    box(-2.188,0,.932,.246,.061,.101,rubber)
    box(-2.238,0,.961,.173,.021,.023,chrome)
    box(-2.14,0,.451,1.73,.124,.161,iron)
    box(-2.208,0,.501,1.67,.039,.04,rubber)
    for(let j=0;j<8;j++)box(-.917,-.661+j*.189,.78,.092,.056,2.29,iron)
  }else if(k===2){
    box(-2.159,0,.88,.032,.795,.031,rubber)
    box(-2.182,.108,.942,.151,.056,.036,iron)
    box(-2.18,0,.415,1.491,.123,.154,iron)
    for(const s of [-1,1])for(const yy of [.722,1.41])box(-2.111,s*.57,yy,.094,.043,.147,iron)
  }else if(k===4){
    box(-2.171,0,.379,1.64,.051,.168,chrome)
    for(const s of [-1,1])m.beam([-2.23,.329,s*.454],[-1.89,.329,s*.454],.041,chrome,T.metal,8)
  }else if(k===5){
    // Twin pedestal wing with a thin trailing lip.
    for(const s of [-1,1])box(-1.945,s*.514,.897,.04,.211,.129,iron)
    box(-1.944,0,1.087,1.658,.042,.165,0x343537)
    box(-2.031,0,1.098,1.65,.037,.016,0x1a2228)
  }else if(k===6||k===7){
    for(const s of [-1,1]){
      box(.083,s*(k===6?.749:.825),.439,.165,.067,1.57,rubber)
      box(.083,s*(k===6?.827:.907),.452,.023,.044,1.57,chrome)
      box(-1.479,s*(k===6?.63:.762),.175,.279,.391,.036,rubber)
    }
    if(k===7)box(-2.128,0,1.069,.273,.059,.052,chrome)
  }else if(k===8){
    box(-2.19,0,.337,1.761,.094,.107,chrome)
  }else if(k===9){
    box(-1.543,0,1.302,1.411,.041,.188,rubber)
  }else{
    box(-2.223,0,k===0?.346:.408,1.612,.065,.081,iron)
    box(-2.17,0,k===0?.864:.81,.202,.043,.052,chrome)
  }
}
export function luggageRack(){
  const m=new Batch(),x=0,l=1.37,h=0
  const ash=0xad7840,tarp=0x8a5130,straps=0x433a30
  for(const z of [-.603,.603]){
    m.box([x,z],h+.074,l+.095,.063,.068,iron,T.metal)
    m.box([x,z],h+.173,l+.103,.079,.043,ash,T.wood)
    for(let i=-1;i<=1;i++)m.box([x+l*.44*i,z],h-.122,.068,.39,.078,rubber,T.metal)
  }
  for(const side of [-1,1]){
    m.box([x+side*l*.495,0],h+.125,.045,.126,1.218,ash,T.wood)
    m.box([x+side*l*.495,0],h+.226,.056,.023,1.262,iron,T.metal)
  }
  for(let i=0;i<5;i++)m.box([x+l*(i-2)*.221,0],h+.066,.09,.063,1.158,ash,T.wood)
  // Waxed canvas parcels with a rolled edge and two webbing straps.
  m.box([x,0],h+.127,l*.914,.184,1.136,tarp,T.cloth)
  m.box([x,0],h+.294,l*.858,.043,1.064,0x936245,T.cloth)
  for(const sign of [-1,1]){
    m.box([x,sign*.289],h+.117,l*.926,.236,.094,straps,T.cloth)
    m.box([x-l*.462,sign*.289],h+.22,.027,.079,.133,chrome,T.metal)
    m.box([x-l*.478,sign*.289],h+.24,.016,.041,.089,straps,T.metal)
  }
  const geo=geometry(m.bake())
  geo.setAttribute('axle',new THREE.BufferAttribute(new Float32Array(m.n*3),3))
  return geo
}
export function detailing(k){
  const fit=vehicleFit[k],m=new Batch(),ranges=[]
  rear(m,fit,k)
  cabinGeometry(m,ranges,k)
  if(k===3){
    const start=m.n
    // The boot inventory controls these travel cases in the truck bed.
    for(let i=0;i<2;i++){
      const p=[-.39,i?.372:-.351],w=i?.678:.571
      m.box(p,.801,.86,.41,w,i?0x566150:0x966a41,T.cloth)
      m.box(p,1.208,.88,.058,w+.026,0x433c34,T.metal)
      for(const d of [-.28,.28])m.box([p[0]+d,p[1]],.8,.054,.481,w+.027,0x3f3a32,T.cloth)
      m.box([p[0]-.442,p[1]],1.031,.037,.067,.158,chrome,T.metal)
    }
    ranges.push([start,m.n,0,0,-1])
  }
  for(const x of fit.axle)for(const side of [-1,1]){
    const first=m.n
    wheel(m,fit,x,side,k)
    ranges.push([first,m.n,x,fit.hub,fit.z*side])
  }
  const geo=geometry(m.bake()),hubs=new Float32Array(m.n*3)
  for(const [start,end,x,y,z] of ranges)for(let i=start;i<end;i++){
    hubs[i*3]=x;hubs[i*3+1]=y;hubs[i*3+2]=z
  }
  geo.setAttribute('axle',new THREE.BufferAttribute(hubs,3))
  return geo
}
function plateTexture(){
  const c=document.createElement('canvas')
  c.width=1024;c.height=512
  const ctx=c.getContext('2d')
  ctx.textAlign='center';ctx.font='bold 24px Arial, sans-serif'
  for(let i=0;i<plates.length;i++){
    const x=(i%8)*128,y=(i>>3)*32
    ctx.fillStyle=i%3?'#d2b36c':'#d2cfb2';ctx.fillRect(x,y,128,32)
    ctx.fillStyle='#282924'
    ctx.fillText(plates[i],x+64,y+24,109)
  }
  const t=new THREE.CanvasTexture(c)
  t.anisotropy=4;return t
}
export class Coachwork{
  constructor(view){
    const mat=view.material({plates:{value:plateTexture()},...springUniforms()})
    mat.defines.COACH=1
    const group=(geo,limit)=>{
      const mesh=new THREE.InstancedMesh(geo,mat,limit)
      installDamage(mesh.geometry,limit)
      installStyle(mesh.geometry,limit)
      mesh.frustumCulled=false;mesh.count=0
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.layers.enable(1);mesh.layers.enable(2)
      view.scene.add(mesh)
      return mesh
    }
    this.parts=vehicleFit.map((_,k)=>group(detailing(k),24))
    this.carriers=group(luggageRack(),96)
    this.bottoms=[]
    this.floor=k=>{
      const data=geometry(underbody(k))
      data.setAttribute('axle',new THREE.BufferAttribute(new Float32Array(data.attributes.position.count*3),3))
      const part=group(data,24)
      part.layers.enable(5);this.batches.push(part)
      return part
    }
    this.rackLocal=new THREE.Matrix4();this.rackWorld=new THREE.Matrix4()
    this.batches=[...this.parts,this.carriers]
  }
  clear(){
    for(const m of this.batches)m.count=0
  }
  add(g,v,matrix){
    const k=(v.model||0),mesh=this.parts[k]
    if(mesh.count>=24)return
    const a=matrix.elements
    a[3]=hash(v.id)%plates.length
    a[11]=lampBits(v,g.time,v.id===g.driving,Object.keys(g.cache['boot/'+v.id]||{}).length)
    if(v.id===g.driving)springPose(mesh.material,v,vehicleFit[k])
    setStyle(mesh,mesh.count,v)
    setDamage(mesh,mesh.count,v)
    mesh.setMatrixAt(mesh.count++,matrix)
    if(v.tumble&&Math.abs(v.tumble.angle)>.32){
      const base=this.bottoms[k]??=this.floor(k)
      setStyle(base,base.count,v)
      setDamage(base,base.count,v)
      base.setMatrixAt(base.count++,matrix)
    }
    if(v.rack){
      const {x,length,h}=carriers[k]
      const [centre,height]=bodyPoint(series(v).shape,x,h)
      const local=this.rackLocal.makeScale(length/1.37,1,1).setPosition(centre,height,0)
      const m=this.rackWorld.multiplyMatrices(matrix,local),e=m.elements
      e[3]=e[7]=e[11]=0;e[15]=2
      this.carriers.setMatrixAt(this.carriers.count++,m)
    }
  }
  flush(){
    for(const mesh of this.batches){
      mesh.visible=mesh.count>0
      if(mesh.count)mesh.instanceMatrix.needsUpdate=true
    }
  }
}

