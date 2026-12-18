import {mirrorMount,MirrorCharms} from './mirror-charms.js'
import {classics} from './classics.js'
import {flashesAllowed} from './display-options.js'
import * as T from 'three'
import {Batch,T as M} from './mesh.js'
import {cabins} from './cabin.js'
import {coachPlan} from './coach/plan.js'
import {sightHeight,wingMirror} from './coach/mounts.js'
import {geometry} from './actors.js'
import {carRotation} from './driver.js'
import {Instruments,clusters} from './instruments.js'

// Only the occupied car gets close-up trim. These channels are local to
// the CAB_DASH material and do not take any layers from the surface atlas.
const clocks=64,glass=65,grain=66,leather=67,stereo=79
const metal=0x8d918c,black=0x161a19,lip=0x383c38
export function trimGeometry(k,plan){
  const m=new Batch(),{hip,roof,column=0}=cabins[k]
  const sill=plan?plan.sill-plan.dy:cabins[k].sill
  const top=plan?plan.top-plan.dy:cabins[k].top
  const [x,,z]=hip,wood=k===1||k===3||k===4||k===7||plan?.brass,trim=plan?.brass?0x935a31:clusters[k].trim
  const box=(x,y,z,w,h,d,c,t=M.solid)=>m.box([x,z],y,w,h,d,c,t,[1,0],true)
  const pin=(x,y,z,r,c)=>m.beam([x,y,z],[x-.011,y,z],r,c,M.metal,10,r,true)
  const edge=x+.569
  if(k===7&&!plan){
    const seal=z=>[.894-.214*z*z,cabins[k].stops[2]+.002,z]
    for(let i=-5;i<5;i++)m.beam(seal(i*.141),seal((i+1)*.141),.012,black,M.solid,5)
  }
  // The single-seat machines have a narrow instrument pod mounted
  // directly over the column. Keep the gauges and stereo functional.
  const single=plan?.single
  const displayY=sill+([-.042,-.012,.098,.063][k]??(.55*(top-sill)-.239))
  const high=single?hip[1]+column+.404:plan?Math.min(sightHeight(plan)-plan.dy-.163,displayY):displayY
  if(single){
    box(edge+.051,high-.216,z,.151,.216,.391,black)
    box(edge-.036,high-.178,z,.032,.074,.246,lip)
    const at=(a,h)=>[edge-.055,high+h,z+a]
    m.quad(at(-.112,-.174),at(.112,-.174),at(.112,-.126),at(-.112,-.126),0xffffff,stereo)
    for(const s of [-1,1])pin(edge-.029,high-.144,z+s*.142,.016,metal)
  }else{
    // Soft pad, veneer and the raised ridge running up to the screen.
    if(plan){
      const width=Math.min(plan.w,plan.glassW+.048)
      const reach=Math.max(.098,plan.front-plan.dx-edge+.043)
      box(edge+reach/2,sill-.454,0,reach,.431,width*2,wood?0x503625:0x292b2d,wood?grain:leather)
      box(edge,sill-.451,0,.087,.25,width*1.936,wood?0x784428:0x303032,wood?grain:leather)
      for(const end of [-1,1]){
        const start=.652
        if(width>start)box(edge+.073,sill-.073,(start+width)*.5*end,.215,.065,width-start,0x383c3b,leather)
      }
    }
    box(edge+.16,sill-.061,0,.357,.058,1.351,k===1?0x40352b:0x393f40,leather)
    box(edge-.004,sill-.185,0,.061,.117,1.317,trim,wood?grain:M.metal)
    for(const a of [-.072,-.189])box(edge-.038,sill+a,0,.01,.006,1.32,metal,M.metal)
    for(const a of [-.058,-.203])box(edge-.035,sill+a,0,.015,.012,1.33,black)
    const vents=(at,width,y)=>{
      box(edge-.048,y-.004,at,.027,.069,width+.013,lip)
      box(edge-.057,y,at,.03,.061,width,0x0b1014)
      for(let i=0;i<6;i++)box(edge-.073,y+.006+i*.009,at,.01,.003,width-.01,0x505354,M.metal)
      box(edge-.078,y+.018,at-.025,.013,.009,.033,metal)
    }
    for(const s of [-1,1]){
      vents(s*.574,.117,sill-.159)
      // Long grilles inset into the upper pad.
      box(edge+.205,sill-.004,s*.32,.058,.004,.379,0x0b1112)
      for(let i=0;i<4;i++)box(edge+.186+.012*i,sill,s*.32,.003,.001,.368,lip)
    }
    // The head unit sits above the tape transport, in sight with hands
    // on the wheel. The glass is inset in two levels of trim.
    box(edge-.051,sill-.167,-.077,.038,.081,.253,lip)
    box(edge-.069,sill-.161,-.077,.019,.069,.241,black)
    const display=(side,at)=>[edge-.0795,sill+at,-.077+side*.112]
    m.quad(display(-1,-.151),display(1,-.151),display(1,-.103),display(-1,-.103),0xffffff,stereo)
    box(edge-.082,sill-.159,-.077,.008,.003,.216,metal)
    box(edge-.042,sill-.182,.068,.019,.101,.067,black)
    for(const i of [-1,1]){
      box(edge-.059,sill-.149+i*.023,.068,.017,.035,.051,i>0?0x82251a:lip)
      box(edge-.069,sill-.133+i*.023,.068,.006,.004,.023,i>0?0xe5784c:metal)
    }
    // Glove compartment with inset handle and keyhole.
    box(edge-.019,sill-.308,-.33,.032,.1,.403,black)
    box(edge-.021,sill-.303,-.33,.036,.091,.389,lip,leather)
    box(edge-.045,sill-.249,-.33,.024,.029,.139,black)
    box(edge-.055,sill-.236,-.332,.014,.009,.115,metal,M.metal)
    pin(edge-.061,sill-.238,-.236,.012,metal)
    // Radio, top-loading tape slot, two milled knobs and a row of presets.
    box(edge-.045,sill-.331,-.028,.075,.132,.263,black)
    box(edge-.084,sill-.264,-.028,.006,.027,.143,0x080b09)
    box(edge-.09,sill-.258,-.028,.008,.004,.126,0x60594d)
    for(const s of [-1,1]){
      pin(edge-.082,sill-.264,-.028+s*.099,.021,metal)
      pin(edge-.093,sill-.264,-.028+s*.099,.018,lip)
      box(edge-.105,sill-.254,-.028+s*.099,.004,.006,.003,0xffefd0)
    }
    for(let i=0;i<6;i++)box(edge-.092,sill-.311,-.116+.035*i,.023,.018,.031,0x555953)
  }
  // A bevel around a slightly tilted, recessed bank of gauges.
  const w=.181,d=x+.479
  const corners=(r,y,wide)=>[[d+r,y,z-wide],[d+r,y,z+wide]]
  const ring=(bottom,upper,shade,t)=>{
    m.quad(bottom[0],bottom[1],upper[1],upper[0],shade,t)
  }
  const a=corners(-.01,high-.109,w-.013),b=corners(.012,high-.005,w-.013)
  const c=corners(-.029,high-.126,w),e=corners(-.011,high+.009,w)
  const f=corners(.142,high-.002,w-.008)
  ring(a,b,0xffffff,clocks);ring(c,a,lip,M.solid);ring(b,e,black,M.solid);ring(e,f,lip,leather)
  ring(f,corners(.224,single?high-.16:sill-.019,w-.022),lip,leather)
  for(let i=0;i<2;i++){
    m.quad(c[i],e[i],b[i],a[i],black)
    m.quad(c[i],e[i],f[i],[d+.142,high-.123,f[i][2]],lip,leather)
    const side=i?1:-1
    // Stalks behind the wheel, clear of the palms.
    m.beam([x+.461,hip[1]+column+.289,z+side*.034],[x+.441,hip[1]+column+.323,z+side*.167],.008,black,M.solid,7)
    m.beam([x+.441,hip[1]+column+.323,z+side*.163],[x+.444,hip[1]+column+.342,z+side*.206],.015,lip,M.solid,8,.015,true)
  }
  const [forward,y,mirrorZ]=mirrorMount(k,plan)
  const pt=(a,b,r=0)=>[forward+a*.272+r,y+b,mirrorZ+a*.962]
  const face=(u,h,v,color,t)=>m.quad(pt(-u,-h,v),pt(u,-h,v),pt(u,h,v),pt(-u,h,v),color,t)
  // The van uses the rear camera. The other cars have a small stem.
  const mounted=single||plan?.open
  const anchor=plan?mounted?[edge+.038,single?high-.121:sill-.038,single?z-.165:mirrorZ]:
    [plan.crown-plan.dx-.04,top+.018,mirrorZ]:[k===5?x+.149:forward-.055,roof,.069]
  m.beam(pt(-.016,mounted?-.027:.032,.017),anchor,.009,black,M.solid,8)
  face(.111,.036,0,black,M.solid)
  face(.106,.032,-.0018,lip,M.metal)
  face(.101,.028,-.0029,0xffffff,glass)
  for(const a of [-1,1]){
    m.quad(pt(.11*a,-.036),pt(.11*a,.036),pt(.11*a,.036,.021),pt(.11*a,-.036,.021),black)
    m.quad(pt(-.11,.036*a),pt(.11,.036*a),pt(.11,.036*a,.021),pt(-.11,.036*a,.021),black)
  }
  // Both wing mirrors sample their own portion of the same wide shot.
  // The housing belongs to the generated body, independent of the trim.
  if(plan&&(single||plan.brass||plan.form==='cart'||plan.form==='buggy'||plan.key==='tourbus'))return geometry(m.bake())
  const mirror=plan&&wingMirror(plan)
  const [mx,my,mz,wide,tall,rake]=plan?
    plan.bus?[plan.front-plan.dx-.021,top-.246,plan.w+.167,.14,.311,0]:
    [mirror.x-plan.dx-(mirror.round?.027:.071),mirror.y-plan.dy,mirror.z,
      mirror.round?.097:mirror.d*.815,mirror.round?.091:mirror.h*.759,0]:
    classics[k-4]?.mirror??[
    [.547,1.011,.855,.158,.097,-.317],[.596,1.0,.863,.157,.078,-.073],
    [.646,1.348,.866,.149,.219,-.301],[1.62,1.338,.866,.145,.11,-.12]
  ][k]
  for(const side of [-1,1]){
    const point=(a,b,offset=0)=>[mx+side*rake*a+offset,my+b,mz*side+a]
    const face=(w,h,offset,n,color)=>m.quad(point(-w,-h,offset),point(w,-h,offset),point(w,h,offset),
      point(-w,h,offset),color,n,.296,.87,side===1?.677:.027,.043)
    face(wide*.541,tall*.552,0,M.solid,black)
    face(wide*.5,tall*.5,-.0023,glass,0xffffff)
  }
  return geometry(m.bake())
}
export const dashFragment=`
 #ifdef CAB_DASH
 if(m==64){
   albedo=texture(dials,vec2(st.x,(1.+2.*st.y)/3.)).rgb;
   emissive=.97+.08*day;
 }else if(m==79){
   albedo=texture(dials,vec2(st.x,st.y/3.)).rgb;
   emissive=1.;
 }else if(m==65){
   vec3 view=texture(rearGlass,vec2(1.-st.x,st.y)).rgb;
   albedo=view*vec3(.83,.885,.892)+vec3(.027,.036,.039);
   emissive=.97;
 }else if(m==66){
   float grain=noise2(st*vec2(1.5,115.)+noise2(st*vec2(5.,21.))*1.6);
   albedo*=.68+.53*grain+.13*noise2(st*vec2(4.,271.));
   shine=.114;spec=.192;
 }else if(m==67){
   float pebble=tex(9,st*6.).r;
   albedo*=.67+pebble*.45+noise2(st*405.)*.19;
   ao*=.72+.22*smoothstep(0.,.019,min(st.x,st.y));
   spec=.027;
 }
 #endif
`

export class Fascia{
  constructor(view){
    this.instrument=new Instruments()
    this.camera=new T.PerspectiveCamera(32,3.59,.12,480)
    this.target=new T.WebGLRenderTarget(384,108)
    this.material=view.material({dials:{value:this.instrument.texture},rearGlass:{value:this.target.texture}})
    this.material.defines.CAB_DASH=1
    this.charms=new MirrorCharms()
  }
  fit(k,plan){
    if(!this.mesh||this.plan!==plan){
      this.mesh?.removeFromParent()
      this.mesh?.geometry.dispose()
      this.mesh=new T.Mesh(trimGeometry(k,plan),this.material)
      this.mesh.visible=false
      this.plan=plan
    }
    return this.mesh
  }
  // Keep the full-resolution scene on the windscreen. Looking behind
  // samples the real road and actors at a reduced rate and pixel budget.
  update(view,g){
    const v=g.vehicles[g.driving],k=(v.model||0),hip=cabins[k].hip,plan=coachPlan(v)
    if(this.mesh)this.mesh.visible=false
    const mesh=this.fit(k,plan)
    if(!mesh.parent)view.scene.add(mesh)
    if(v.charm||this.charms.active)this.charms.mount(mesh,v,view.settings.motion!==false,plan)
    this.instrument.update(g,v,!flashesAllowed(view.settings))
    mesh.rotation.copy(carRotation(v))
    mesh.position.set(v.p[0]-view.origin[0],v.y+(v.ride||0),v.p[1]-view.origin[1])
    mesh.translateX(plan.dx);mesh.translateY(plan.dy);mesh.translateZ(plan.hip[2]-hip[2])
    // The dashboard is fitted after the shared world pass, including
    // frames when the rear-view camera keeps its previous texture.
    mesh.updateMatrixWorld(true)
    const seconds=g.time-(this.at??-99)
    if(this.id!==v.id||seconds<0||seconds>=[.116,.077,.057][view.quality]){
      this.at=g.time;this.id=v.id
      const c=this.camera
      c.quaternion.copy(mesh.quaternion)
      c.position.set(plan.R-plan.dx-.387,sightHeight(plan)-plan.dy,hip[2]-plan.hip[2]).applyQuaternion(c.quaternion).add(mesh.position)
      c.rotateY(Math.PI*.5);c.rotateX(-.092)
      mesh.visible=false
      view.gl.setRenderTarget(this.target);view.gl.render(view.scene,c)
    }
    mesh.visible=true
  }
}
