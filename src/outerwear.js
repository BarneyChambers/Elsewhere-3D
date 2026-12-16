import {Batch,T as mat} from './mesh.js'
import {clamp} from './geo.js'
import {geometry} from './actors.js'
import {Vector3,CatmullRomCurve3} from 'three'
import {deinterleaveAttribute} from 'three/addons/utils/BufferGeometryUtils.js'

const smooth=t=>clamp(t)**2*(3-2*clamp(t))
// This particular touring rig is one welded surface, including its stock
// rucksack. Shape a second closed rest mesh over the back of the jacket.
// Skin weights, neck, fingers, face and animation tracks stay untouched.
export function shellFit(mesh){
  // GLB interleaves the skin indices and other attributes with positions.
  for(const name of ['position','normal']){
    const attr=mesh.geometry.getAttribute(name)
    if(attr.isInterleavedBufferAttribute)mesh.geometry.setAttribute(name,deinterleaveAttribute(attr))
  }
  const {position:p,normal:n}=mesh.geometry.attributes
  const base=p.array.slice(),normal=n.array.slice(),coat=base.slice(),drape=normal.slice()
  const v=new Vector3()
  let compact=false
  for(let i=0;i<p.count;i++){
    if(mesh.geometry.attributes.uv.getX(i)<-7)continue
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(y<.995||y>1.617||z>-.012||Math.abs(x)>.204)continue
    const high=smooth((y-1.396)/.21)
    const fade=smooth((y-.994)/.062)*smooth((1.62-y)/.027)*smooth((.214-Math.abs(x))/.038)
    const depth=-.032-.043*smooth((y-1.04)/.23)-.012*high+.042*(x/.181)**2
    const amount=fade*smooth((depth+.011-z)/.037)
    if(!amount)continue
    const factor=amount*smooth((-z-.066)/.135)
    coat[i*3]*=1-factor*(.11+.26*high)
    coat[i*3+1]+=factor*((1.28-y)*.19-.032*high)
    coat[i*3+2]+=amount*(depth+.039*(z-depth)-z+.002*Math.sin(y*99+2*Math.cos(26*x)))
    v.set(x*3.6,.32*(y-1.28),-1).normalize()
    for(let j=0;j<3;j++)drape[i*3+j]+=(v.getComponent(j)-drape[i*3+j])*amount
  }
  return useCoat=>{
    if(compact===useCoat)return
    compact=useCoat
    p.array.set(compact?coat:base);n.array.set(compact?drape:normal)
    p.needsUpdate=n.needsUpdate=true
  }
}

// One batched shoulder bag with a curved leather strap, fold-over flap,
// top seam, corner reinforcements and a brass clasp.
export function satchelMesh(name,model='satchel'){
  const flight=model==='flightbag',postal=model==='postbag'
  const b=new Batch(),hiker=name==='hiker',large=name==='fisherman'
  const width=large?.176:hiker?.158:.142,top=hiker?1.465:large?1.392:1.365
  const y=(hiker?1.012:large?.928:.968)+(flight?.112:postal?.054:0)
  const z=(hiker?-.102:large?-.185:-.121)-(flight?.052:postal?.027:0)
  const x=width*(flight?.17:postal?.42:.66)
  const leather=flight?0xc0a87b:0x633c25,cloth=0xbe7623,edge=0x896139,brass=0xe5b260
  const block=(u,t,w,h,d,o,c,m=mat.cloth)=>b.box([x+u,z+o],y+t,w,h,d,c,m,[1,0],true)
  // Loft a soft satchel around rounded cross-sections. The flap has a
  // second contour and fine leather piping at both ends.
  function roundPanel(rings,c,depthOffset=0){
    const point=(a,w)=>Math.sign(a)*Math.pow(Math.abs(a),.415)*w
    let prev,prevWidth
    for(const [t,w,d] of rings){
      const row=[]
      for(let j=0;j<24;j++){
        const a=j*Math.PI/12
        row.push([x+point(Math.cos(a),w),y+t,z+depthOffset+point(Math.sin(a),d)])
      }
      if(prev)for(let j=0;j<24;j++){
        const k=(j+1)%24
        if(!w)b.tri(prev[j],row[j],prev[k],c,mat.cloth,.066,.18)
        else if(!prevWidth)b.tri(prev[j],row[j],row[k],c,mat.cloth,.066,.18)
        else b.quad(prev[j],row[j],row[k],prev[k],c,mat.cloth,.066,.18,null,j*.066,t*3)
      }
      prev=row;prevWidth=w
    }
  }
  if(flight||postal){
    const base=flight?0x104357:0x73381f,flap=flight?0x1b7078:0xa7512e
    const binding=flight?0xc7b58e:0x4e291e,trim=flight?0xe7ddb5:0xb0784d
    const seam=(u,t,o,w,h,d=.0047,c=trim)=>b.beam([x+u,y+t,z+o],[x+w,y+h,z+o],d,c,mat.cloth,6)
    const latch=(u,t,o)=>{
      block(u,t-.049,.03,.104,.012,o,binding)
      for(const v of [-1,1]){
        block(u+v*.016,t-.015,.005,.031,.012,o-.009,brass,mat.metal)
        block(u,t+v*.014-.002,.031,.0045,.012,o-.009,brass,mat.metal)
      }
      block(u,t-.005,.004,.023,.015,o-.012,brass,mat.metal)
    }
    if(flight){
      // Overhead-locker shape, an arched zip, webbing and a raised wing.
      roundPanel([[-.142,0,0],[-.138,.167,.067],[-.119,.199,.089],[.069,.19,.086],[.126,.163,.074],[.146,.096,.051],[.149,0,0]],flap)
      roundPanel([[-.147,0,0],[-.14,.181,.079],[-.112,.2,.091],[-.096,.194,.089],[-.093,0,0]],base)
      roundPanel([[-.105,0,0],[-.101,.115,.015],[-.086,.127,.025],[-.003,.127,.024],[.015,.107,.02],[.018,0,0]],base,-.085)
      for(const s of [-1,1]){
        const u=s*.138
        block(u,-.116,.029,.217,.013,-.08,trim)
        seam(u,.085,-.081,s*.084,.124,.011,binding)
        seam(s*.084,.124,-.081,s*.031,.159,.011,binding)
        // Three feather tapers cast a highlight across the breast pocket.
        for(let i=0;i<3;i++)seam(.01*s,.035+i*.009,-.091,(.047+i*.019)*s,.045+i*.012,.0037,0xefe4c8)
        seam(s*.114,.003,-.106,s*.101,-.076,.0028)
      }
      seam(-.032,.159,-.081,.032,.159,.012,binding)
      block(0,.033,.028,.027,.013,-.094,brass,mat.metal)
      seam(-.107,.002,-.107,.107,.002,.0037)
      block(.087,-.025,.008,.027,.008,-.11,brass,mat.metal)
      latch(-.138,-.043,-.085);latch(.138,-.043,-.085)
    }else{
      roundPanel([[-.135,0,0],[-.132,.149,.045],[-.118,.186,.068],[.091,.186,.066],[.129,.154,.055],[.13,0,0]],base)
      roundPanel([[-.034,0,0],[-.032,.131,.01],[-.017,.181,.017],[.102,.182,.015],[.134,.155,.011],[.137,0,0]],flap,-.066)
      roundPanel([[.087,0,0],[.098,.188,.077],[.132,.166,.071],[.138,.116,.059],[.139,0,0]],flap)
      for(const s of [-1,1]){
        seam(.158*s,-.022,-.08,.174*s,.105,.004,binding)
        seam(.158*s,-.022,-.08,.126*s,-.026,.004,binding)
        latch(s*.113,-.063,-.076)
        block(.113*s,-.013,.03,.047,.011,-.084,binding)
        block(.033*s,.136,.013,.028,.017,-.035,binding)
        seam(.039*s,.056,-.089,0,.035,.0025)
      }
      seam(-.125,-.026,-.08,.125,-.026,.004,binding)
      seam(-.037,.164,-.035,.037,.164,.008,binding)
      block(0,.015,.087,.046,.006,-.082,0x532b1c)
      for(const t of [.014,.061])block(0,t,.087,.004,.006,-.086,trim)
    }
  }else{
    roundPanel([[-.102,0,0],[-.101,.114,.039],[-.083,.144,.052],[.07,.149,.05],[.092,.131,.044],[.099,0,0]],cloth)
    roundPanel([[-.012,0,0],[-.009,.124,.009],[.008,.148,.015],[.082,.144,.014],[.103,.108,.009],[.106,0,0]],0xd68b27,-.052)
    roundPanel([[.064,0,0],[.076,.152,.052],[.098,.133,.056],[.108,.109,.032],[.11,0,0]],0xd68b27)
    for(const side of [-1,1]){
      const v=side*.128
      b.beam([x+v,y+.083,z-.049],[x+v,y+.004,z-.059],.0038,edge,mat.cloth)
      b.beam([x+side*.141,y+.06,z-.031],[x+side*.135,y-.088,z-.034],.0042,leather,mat.cloth)
      block(.095*side,-.086,.009,.079,.012,-.05,edge)
      block(.097*side,.026,.028,.012,.01,-.066,leather)
      block(.097*side,.029,.02,.006,.011,-.069,brass,mat.metal)
    }
    b.beam([x-.129,y-.004,z-.061],[x+.129,y-.004,z-.061],.0037,edge,mat.cloth)
    for(let i=-10;i<11;i++)block(i*.011,.004,.006,.002,.004,-.066,0xf2ce8a)
    block(0,-.056,.041,.116,.013,-.069,leather)
    block(0,-.044,.049,.034,.012,-.077,brass,mat.metal)
    block(0,-.038,.023,.022,.013,-.078,leather)
  }
  const path=new CatmullRomCurve3([
    new Vector3(x-.117,y+.072,z),new Vector3(-.057,top-.159,z-.023),
    new Vector3(-.113,top-.021,z+.014),new Vector3(-.115,top+.006,.018),
    new Vector3(-.119,top-.042,large?.156:.142),new Vector3(.017,top-.188,hiker?.26:large?.201:.162),
    new Vector3(width,top-.296,hiker?.174:.124),new Vector3(width+.038,y+.136,.041),
    new Vector3(x+.128,y+.076,z)
  ])
  let a
  for(let i=0;i<=44;i++){
    const p=path.getPoint(i/44),t=path.getTangent(i/44),v=new Vector3(1,0,0)
    v.addScaledVector(t,-v.dot(t)).normalize()
    const next=[p.clone().addScaledVector(v,-.018).toArray(),p.clone().addScaledVector(v,.018).toArray()]
    if(a)b.quad(...a,next[1],next[0],i===29||i===31?brass:leather,mat.cloth,.11,.08)
    a=next
  }
  return geometry(b.bake())
}

// A ribbed wool collar and two folded ends weighted to the torso. The
// outer edge follows each coat's standing collar in the skinned bind pose.
const necks={
  hiker:[1.507,.171,.192,.047,.041,.224],
  fisherman:[1.472,.166,.204,-.028,.047,.215],
  'female-mechanic':[1.415,.114,.127,-.031,.026,.123]
}
export function scarfMesh(name){
  const [y,width,depth,z,dip,front]=necks[name],b=new Batch()
  const dark=0x164343,green=0x236563,teal=0x32817d,gold=0xc3a16a
  const rings=[[-.069,.846,dark],[-.061,1,dark],[-.039,1.025,green],[-.022,1.036,teal],[-.016,1.04,gold],
    [-.01,1,green],[-.006,.989,dark],[.004,1.018,green],[.025,.986,teal],[.037,.945,green],[.032,.731,dark]]
  let prev
  for(const [lift,amount,col] of rings){
    const ring=[]
    for(let j=0;j<28;j++){
      const a=j*Math.PI/14,side=Math.sin(a),forward=Math.cos(a)
      const r=amount+.019*Math.sin(4*a+lift*41)
      ring.push([width*r*side,y+lift-dip*forward+.007*Math.sin(3*a+lift*17),z+r*depth*forward])
    }
    if(prev)for(let j=0;j<28;j++){
      const next=(j+1)%28
      b.quad(prev[j],prev[next],ring[next],ring[j],col,mat.knit,.12,.23)
    }
    prev=ring
  }
  for(const side of [1,-1]){
    let last
    const drop=side>0?.312:.232
    for(let i=0;i<=16;i++){
      const t=i/16,cy=y-.031-dip-t*drop
      const x=width*(.424+.166*Math.cos(t*4)+side*t*.22)
      const cz=(z+depth*.93+.013)*(1-t)+front*t+.017*Math.sin(t*9)
      const points=[]
      for(let j=-2;j<=2;j++){
        const col=j/2
        points.push([x+.045*col,cy+.011*col,cz+.008*Math.cos((col+t)*3)+side*.008])
      }
      if(last)for(let k=0;k<4;k++){
        const c=i===13||i===15?gold:k===0||k===3?green:teal
        b.quad(points[k],points[k+1],last[k+1],last[k],c,mat.knit,.066,.124)
      }
      last=points
    }
    for(const p of last)b.beam(p,[p[0]+side*.004,p[1]-.024,p[2]-.002],.0044,green,mat.knit,4)
  }
  return geometry(b.bake())
}
