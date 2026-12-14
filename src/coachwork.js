import * as THREE from 'three'
import {cabinGeometry} from './cabin.js'
import {geometry} from './actors.js'
import {T,Batch} from './mesh.js'
import {TAU,hash,random} from './geo.js'

// Measured in the converted meshes, +x forward, +z to the driver's right.
// The face of each wheel sits just beyond the original baked wheel centres.
export const vehicleFit=[
  {axle:[-1.26,1.25],hub:.306,radius:.212,z:.842,lamp:[-2.135,.817,.609,.306,.144],plate:[-2.221,.517],nose:[2.142,.656,.59]},
  {axle:[-1.22,1.34],hub:.308,radius:.213,z:.82,lamp:[-2.169,.723,.733,.134,.25],plate:[-2.179,.668],nose:[2.122,.683,.584]},
  {axle:[-1.49,1.38],hub:.321,radius:.189,z:.787,lamp:[-2.10,1.013,.626,.133,.319],plate:[-2.202,.811],nose:[2.122,.824,.589]},
  {axle:[-1.24,1.28],hub:.301,radius:.248,z:.81,lamp:[-2.209,.727,.672,.187,.133],plate:[-2.218,.755],nose:[2.188,.876,.61]}
]
const rubber=0x252826,iron=0x454745,chrome=0x9b9c96
const across=[0,1],front=[0,-1]
function wheel(m,fit,x,side){
  const {hub,radius,z}=fit
  const p=(a,b,out)=>[x+a,hub+b,(z+out)*side]
  // Lathe the visible face. Nested capped discs waste triangles behind
  // each other, especially the eight inset holes around the hub.
  const profile=[
    [-.061,radius+.014],[.011,radius+.014,rubber],[.017,radius*.953,rubber],
    [.028,radius*.90,chrome],[.033,radius*.838,chrome],[.034,radius*.757,iron],
    [.052,radius*.727,0x777977],[.052,.069,0x8b8982],[.078,.057,iron],[.082,.041,chrome]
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
  for(let j=0;j<8;j++){
    const a=j*TAU/8,dx=Math.cos(a),dy=Math.sin(a)
    const a1=radius*.561
    fan(a1*dx,a1*dy,.024,.053,8,rubber)
    if(j%2===0)fan(.046*dx,.046*dy,.011,.084,6,0xaaa99d)
  }
}
function rear(m,fit,k){
  const [x,h,z,w,l]=fit.lamp,[xp,hp]=fit.plate,[nose,y,at]=fit.nose
  const box=(x,z,y,w,h,d,c,t=T.metal)=>m.box([x,z],y,w,h,d,c,t,across,true)
  // Reflectors, lens dividers and a rubber gasket on each lamp.
  for(const s of [-1,1]){
    box(x+.052,s*z,h-l/2-.02,w+.041,l+.04,.137,rubber)
    box(x-.015,s*z,h-l/2,w,l,.024,0x7f160e,T.tail)
    box(x-.03,s*z,h-l/2+.008,w-.023,l*.25,.01,0xd37b26)
    box(x-.037,s*z,h-l/2+l*.33,w,.011,.007,0x322f29)
    box(nose-.034,s*at,y-.081,k===3?.17:.274,.156,.141,rubber)
    box(nose+.039,s*at,y-.062,k===3?.139:.23,.117,.019,0xc8c9af,T.headlamp)
  }
  for(const [v,y,z0,u] of [[xp,hp,-1,across],[2.23,.453,1,front]]){
    box(v-z0*.057,0,y-.09,.558,.18,.163,0x333531)
    m.panel([v+z0*.031,0],u,y-.071,.521,.14,0xffffff,T.plate)
    for(const s of [-1,1])box(v+z0*.034,s*.242,y-.007,.012,.013,.006,iron)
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
        m.beam([x,.824,.859*s],[x,.824,.881*s],.013,chrome,T.metal,6,.013,true)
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
  }else{
    box(-2.223,0,k===0?.346:.408,1.612,.065,.081,iron)
    box(-2.17,0,k===0?.864:.81,.202,.043,.052,chrome)
  }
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
    wheel(m,fit,x,side)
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
  const ctx=c.getContext('2d'),r=random(91734),letters='ABCDEFGHJKLMNPRSTUWXYZ'
  const letter=()=>letters[r.int(0,letters.length-1)]
  ctx.textAlign='center';ctx.font='bold 24px Arial, sans-serif'
  for(let i=0;i<128;i++){
    const x=(i%8)*128,y=(i>>3)*32
    ctx.fillStyle=i%3?'#d2b36c':'#d2cfb2';ctx.fillRect(x,y,128,32)
    ctx.fillStyle='#282924'
    ctx.fillText(letter()+letter()+' '+r.int(10,99)+' '+letter()+r.int(1,9)+letter(),x+64,y+24,109)
  }
  const t=new THREE.CanvasTexture(c)
  t.anisotropy=4;return t
}
export class Coachwork{
  constructor(view){
    this.turn={value:new THREE.Vector2()}
    const mat=view.material({plates:{value:plateTexture()},wheelTurn:this.turn})
    mat.defines.COACH=1
    this.parts=vehicleFit.map((_,k)=>{
      const mesh=new THREE.InstancedMesh(detailing(k),mat,24)
      mesh.frustumCulled=false;mesh.count=0
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.layers.enable(1);mesh.layers.enable(2)
      view.scene.add(mesh)
      return mesh
    })
  }
  clear(){
    for(const m of this.parts)m.count=0
  }
  add(g,v,matrix){
    const k=v.model%4,mesh=this.parts[k]
    if(mesh.count>=24)return
    const a=matrix.elements
    a[3]=hash(v.id)%128
    if(Object.keys(g.cache['boot/'+v.id]||{}).length)a[11]+=2
    if(v.id===g.driving)this.turn.value.set((v.travel||0)/vehicleFit[k].hub,v.steer||0)
    mesh.setMatrixAt(mesh.count++,matrix)
  }
  flush(){
    for(const mesh of this.parts){
      mesh.visible=mesh.count>0
      if(mesh.count)mesh.instanceMatrix.needsUpdate=true
    }
  }
}

