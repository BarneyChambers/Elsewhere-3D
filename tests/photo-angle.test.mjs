import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,PerspectiveCamera,Vector2,Vector3,Vector4} from 'three'
import {flat,world} from './fixture.mjs'
import {readWorldSave,MAX_SAVE_BYTES} from '../Elsewhere/src/saves.js'
import {View} from '../src/renderer.js'
import {Photo} from '../src/photo.js'
import {photoSubjects,reframeBlock,refit,stillLocal} from '../src/photo-fit.js'
import {matchLens,printTitle,stampFrame,validPhotoFrame} from '../src/photo-stamp.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {footprint} from '../src/coach/plan.js'
import {add,normal,turn} from '../src/geo.js'
import {exportRun,backupBytes} from '../src/saves.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {keepPrint,printLimit,journalPoint} from '../src/finds.js'
import {album} from '../src/journal-panel.js'
import {mapPlaces} from '../src/map-places.js'

const jpeg='data:image/jpeg;base64,/9j/'+'ABCD'.repeat(54)
const value=x=>({value:x})
function camera(g,aspect=16/9){
  const view=Object.assign(Object.create(View.prototype),{
    player:{root:new Object3D()},origin:g.p.slice(),openLeaves:[],pressure:0,camDistance:3.38,eyeBlend:0,
    settings:{fov:57,motion:false},cam:new PerspectiveCamera(57,aspect,.065,8200),particles:{},
    uniforms:{lampOrigin:value(new Vector3()),lampAxis:value(new Vector3()),beams:value(new Vector4()),
      rearLamps:value(new Vector4()),beamDirection:value(new Vector3()),rain:value(0),snow:value(0),lightOn:value(0)},
    screen:{focus:value(0),portraitLens:value(new Vector2())}
  })
  const scene=Object.assign(Object.create(g),{focus:false,glasses:0})
  const photo=scene.photo=Object.assign(Object.create(Photo.prototype),{game:g,scene,view,nearest:12,
    previous:{fov:57},ride:g.targetCar(),update(){}})
  photo.reset()
  return photo
}
function projected(photo,p,y){
  const {view:{origin,cam}}=photo
  const q=new Vector3(p[0]-origin[0],y,p[1]-origin[1]).project(cam)
  assert(Math.abs(q.x)<.91&&Math.abs(q.y)<.91&&Math.abs(q.z)<1,
    JSON.stringify({aspect:cam.aspect,kind:photo.subject,p,y,q}))
}
function pair(span=2,solids=[]){
  const g=world({mode:'explore'},flat(0,0,solids))
  g.p=[-span/2,0];g.yaw=Math.PI
  g.partner={p:[span/2,0],y:.08,yaw:Math.PI,name:'Yen'}
  return g
}

test('pair frames use actual eye and foot coverage at wide, square and portrait aspects',()=>{
  for(const aspect of [21/9,16/9,1,320/664])for(const span of [1.3,2.6,4.5,8.2]){
    const g=pair(span),photo=camera(g,aspect)
    const original=[g.p.slice(),g.yaw,g.camYaw,g.pitch,g.time]
    photo.frame('pair')
    photo.view.camera(photo.scene,0)
    assert(!photo.cropped)
    assert(Math.cos(photo.scene.camYaw)>.97)
    for(const person of [g,g.partner])for(const h of [0,1.85])for(const dx of [-.25,.25]){
      projected(photo,add(person.p,[1,0],dx),person.y+h)
    }
    assert.deepEqual([g.p,g.yaw,g.camYaw,g.pitch,g.time],original)
  }
})

test('a low cart in front of a single leg changes the pair angle. A wall between people closes it',()=>{
  const g=pair(2,[{a:[.61,.91],b:[.84,.91],r:.08,h:.81,y:0}])
  const photo=camera(g)
  photo.frame('pair')
  assert(Math.abs(turn(0,photo.scene.camYaw))>.2)
  assert(!photo.obstructed)
  const apart=pair(2,[{a:[0,-2],b:[0,2],r:.12,h:3,y:0}])
  assert(!photoSubjects(apart).frames.some(([k])=>k==='pair'))
  assert(photoSubjects(g).frames.some(([k])=>k==='pair'))
  g.partner.y+=3
  assert(!photoSubjects(g).frames.some(([k])=>k==='pair'))
})

function vehicle(key,tip=0){
  const g=world({mode:'explore'})
  const v={...orderVehicle(buildOrder(917,key),'field-vehicle'),tip,u:[1,0],p:[0,0],y:0,
    yaw:Math.PI/2,pitch:0,ride:0,v:0,hp:100,fuel:33}
  const dimensions=footprint(v)
  g.vehicles[v.id]=v
  g.space.setDynamic([{vehicle:v,...v,...dimensions}])
  g.p=[0,-1.83]
  return {g,v,...dimensions}
}

test('a parked vehicle ignores only its own shell and includes sidecar and fallen motorcycle footprints',()=>{
  for(const key of ['panel','sidecar','superbike','citybike'])for(const aspect of [16/9,320/664]){
    const {g,v,w,d,h,offset=0}=vehicle(key,key==='superbike'?1.12:0)
    const {ride}=photoSubjects(g)
    assert.equal(ride?.id,v.id)
    const photo=camera(g,aspect)
    photo.frame('ride');photo.view.camera(photo.scene,0)
    assert(photo.hide)
    assert.equal(photo.rideId,v.id)
    assert.deepEqual(photo.center,add(v.p,normal(v.u),offset))
    assert(!photo.cropped&&photo.view.camDistance>1.7)
    for(const x of [-w*.5,w*.5])for(const z of [-d*.5,d*.5])for(const height of [0,h]){
      projected(photo,[x,z+offset],height)
    }
    const e={p:g.p.slice(),frame:stampFrame(photo,'Test ride')}
    assert.equal(reframeBlock(g,e,photoSubjects(g)),'')
    assert.match(reframeBlock(g,e,{ride:{id:'someone else'},frames:[['ride']]}),/original vehicle/)
    photo.frame('free')
    assert(!photo.rideId&&!photo.hide)
    g.p=[0,12]
    assert(!photoSubjects(g).ride)
  }
})

test('mounted framing keeps the rider and returns cleanly to an ordinary driving shot',()=>{
  const {g,v}=vehicle('sidecar')
  g.driving=v.id;g.p=v.p.slice()
  const photo=camera(g)
  photo.frame('ride');photo.view.camera(photo.scene,0)
  assert(!photo.hide)
  projected(photo,v.p,1.87)
  const f=stampFrame(photo,'Both wheels')
  assert.equal(f.rig,'wheel')
  assert.equal(reframeBlock(g,{frame:f,p:g.p.slice()},photoSubjects(g)),'')
  photo.frame('free')
  assert.equal(photo.distance,7.3);assert(!photo.center&&!photo.rideId)
})

test('profile and reverse refit the actual bike, and a replacement vehicle cannot reuse the old anchor',()=>{
  const {g,v}=vehicle('sidecar'),photo=camera(g)
  photo.frame('ride')
  const initial=[photo.scene.camYaw,photo.scene.pitch,photo.fov]
  refit(photo,'profile')
  const side=photo.scene.camYaw
  assert(Math.abs(Math.sin(side))<.01)
  refit(photo,'reverse')
  assert(Math.abs(Math.abs(turn(side,photo.scene.camYaw))-Math.PI)<.01)
  refit(photo,'auto')
  assert.deepEqual([photo.scene.camYaw,photo.scene.pitch,photo.fov],initial)
  assert(stillLocal(g,'ride',v))
  g.vehicles[v.id]={...v}
  assert(!stillLocal(g,'ride',v))
  g.vehicles[v.id]=v;v.p=[0,65]
  assert(!stillLocal(g,'ride',v))
})

test('named prints round-trip a native backup. Legacy prints stay useful. Album and map use safe labels',async()=>{
  const g=world({mode:'explore'}),photo=camera(g)
  g.bag.camera=1
  const title='<p>   Shore\u202e\n&\tPine  '
  const frame=stampFrame(photo,title)
  assert.equal(frame.title,'<p> Shore & Pine')
  assert.equal(Array.from(printTitle('😀'.repeat(45))).length,32)
  assert(keepPrint(g,jpeg))
  assert(keepPrint(g,jpeg,g,null,null,frame))
  const saved=g.snapshot()
  validateSurvivor(saved)
  const state=(await readWorldSave(await exportRun(saved))).progress
  validateSurvivor(state)
  const h=world({saved:state})
  assert.deepEqual(h.prints[1].frame,frame)
  assert.deepEqual(journalPoint(h,'p0'),[0,0])
  const html=album(h)
  assert.match(html,/&lt;p&gt; Shore &amp; Pine/)
  assert.doesNotMatch(html,/<p> Shore/)
  assert.match(html,/reframe:1/);assert.doesNotMatch(html,/reframe:0/)
  assert(mapPlaces(h,h.p,{},[],'','journal').some(x=>x.name.includes(frame.title)))
  h.p=[0,11]
  assert.doesNotMatch(album(h),/reframe:/)
  assert.match(album(h),/Return within/)
  assert.match(album(h),/journalMap:p0/)
  h.p=[0,0];h.y=3.1
  assert.match(album(h),/lower/)
  assert.doesNotMatch(album(h),/reframe:/)
})

test('new optical records are closed, typed and bounded before checkpoint or restore',()=>{
  const g=world({mode:'explore'}),photo=camera(g)
  g.bag.camera=1
  photo.scene.camYaw=Math.PI
  const frame=stampFrame(photo,'At the quay')
  assert(validPhotoFrame(frame))
  for(const patch of [{v:2},{power:4},{p:[0,0]},{angle:4},{subject:'__proto__'},{subject:'ride'},
    {y:null},{rig:'pilot'},{rig:'glass'},{yaw:Math.PI+.001},{pitch:1.9},{distance:-1},{lift:4},{blur:5.1},
    {hide:1},{aspect:0},{title:'x'.repeat(33)},{title:'x\u202ey'},{title:'a\nb'},{fov:90},{fov:11}]){
    const candidate={...frame,...patch}
    assert(!validPhotoFrame(candidate))
    assert(!keepPrint(g,jpeg,g,null,null,candidate))
    const snapshot={...g.snapshot(),prints:[{p:g.p,jpeg,frame:candidate}]}
    assert.throws(()=>validateSurvivor(snapshot),/prints/)
  }
  assert.equal(g.prints.length,0)
  const sound={p:g.p,jpeg,frame}
  assert.throws(()=>validateSurvivor({...g.snapshot(),prints:Array(13).fill(sound)}),/prints/)
  assert.throws(()=>validateSurvivor({...g.snapshot(),prints:[{...sound,jpeg:'bad'}]}),/prints/)
})

test('a full album of the longest names stays under 5 KiB of extra backup data',()=>{
  const {g}=vehicle('superbike'),photo=camera(g)
  photo.frame('ride')
  const frame=stampFrame(photo,'🌍'.repeat(32))
  assert(validPhotoFrame(frame))
  const prints=Array.from({length:printLimit},()=>({p:g.p,jpeg,frame}))
  const state={...g.snapshot(),prints}
  const delta=backupBytes(state)-backupBytes({...state,prints:prints.map(p=>({p:p.p,jpeg}))})
  assert(delta<5120&&delta/MAX_SAVE_BYTES<.00063)
})

test('available optics and current flight altitude gate a recalled frame without changing the live game',()=>{
  const g=world({mode:'explore'}),photo=camera(g)
  g.bag={camera:1,lens:1}
  photo.fov=18
  const e={p:g.p.slice(),frame:stampFrame(photo,'Long view')}
  const why=()=>reframeBlock(g,e,photoSubjects(g))
  assert.equal(why(),'')
  delete g.bag.lens
  assert.match(why(),/telephoto/)
  photo.scene.glasses=6;photo.fov=9
  e.frame=stampFrame(photo,'Glasses')
  assert.match(why(),/field glasses/)
  g.bag.binoculars=1;assert.equal(why(),'')
  g.air=1;assert.match(why(),/footing/)
  g.air=0;photo.scene.glasses=0;g.flight={y:32000};photo.fov=52
  assert(validPhotoFrame(stampFrame(photo,'Upper limit')))
  g.flight.y=-12000
  assert(validPhotoFrame(stampFrame(photo,'Lower limit')))
  g.flight.y=48
  e.frame=stampFrame(photo,'Bird’s eye')
  assert.equal(why(),'')
  g.flight.y=64;assert.match(why(),/lower/)
  g.flight=null;assert.match(why(),/flight/)
  const narrow=matchLens(e.frame,.5,27)
  assert(narrow.cropped&&narrow.fov===89)
  assert.equal(matchLens(e.frame,16/9,27).fov,52)
})
