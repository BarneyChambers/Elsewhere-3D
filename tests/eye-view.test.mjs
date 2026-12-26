import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mesh,Object3D,PerspectiveCamera,ShaderMaterial,Vector2,Vector3 as V,Vector4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world,input,flat} from './fixture.mjs'
import {View} from '../src/renderer.js'
import {segDist2} from '../src/geo.js'
import {Photo} from '../src/photo.js'
import {gunIds,guns,starterIds} from '../src/field-kit.js'
import {pressFocus,liftFocus,reloadField,releaseFocus,selectGun} from '../src/field-state.js'
import {weaponFit} from '../src/weapon-design.js'
import {fieldRay} from '../src/fire-control.js'
import {EyeView} from '../src/eye-view.js'
import {Cockpit} from '../src/cockpit.js'
import {outfits,Survivor} from '../src/survivor.js'
import {fitSurvivor} from '../src/wardrobe/live.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {propMesh} from '../src/field-props.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const unit=value=>({value})
const review=[...starterIds,...[2,10,21,28,30,37,48,51,72,74,77,85,91,93,94,100,176,182,185,186,188,189,190]
  .map(n=>'fw'+String(n).padStart(3,'0'))]
const propGeometry=new Map(review.map(id=>[id,new Mesh(propMesh(id))]))
function fixture(player={root:new Object3D()}){
  const view=Object.create(View.prototype)
  return Object.assign(view,{
    player,eyeBlend:0,eyeView:new EyeView(),origin:[0,0],openLeaves:[],pressure:0,camDistance:3.38,
    settings:{fov:57,motion:true},cam:new PerspectiveCamera(57,16/9,.065,8200),
    props:propGeometry,gear:{root:new Object3D()},particles:{},
    uniforms:{lampOrigin:unit(new V()),lampAxis:unit(new V()),beams:unit(new Vector4()),
      rearLamps:unit(new Vector4()),beamDirection:unit(new V()),rain:unit(0),snow:unit(0),lightOn:unit(0)},
    screen:{focus:unit(0),portraitLens:unit(new Vector2())}
  })
}
function tap(g){pressFocus(g,'mouse',10);liftFocus(g,'mouse',89)}
function cam(view,g,n=60){for(let i=0;i<n;i++)view.camera(g,1/60)}
function render(view,g,n=1){
  const {eyeView,player}=view
  for(let i=0;i<n;i++){
    g.update(1/60,input)
    view.pos(g.p,g.y,player.root.position)
    player.pose(g,g.time,1/60);player.root.updateMatrixWorld(true)
    view.camera(g,1/60)
    eyeView.sync(view,g,1/60)
    eyeView.hideBody(view)
    eyeView.scene.updateMatrixWorld(true)
  }
}
test('a short shoulder orbit clears the crown and reticle and settles against the door frame',()=>{
  // The lintel projects a centimetre farther into the room than its jamb.
  const wall=(z,y,h)=>({a:[-2,z],b:[2,z],y,h,r:.07})
  const g=world({mode:'explore'},flat(0,0,[wall(1.21,0,1.98),wall(1.199,1.98,.75)]))
  g.walkView=false;g.room={y:g.y}
  for(const side of [-1,1])for(const pitch of [-.25,.01,.145,.47]){
    const v=fixture()
    g.shoulder=side;g.pitch=pitch
    cam(v,g)
    assert(v.player.root.visible&&v.camDistance<1.2)
    const pos=v.cam.position.clone()
    for(const x of [-.131,.131]){
      const crown=new V(x,g.y+1.811,.073).project(v.cam)
      assert(crown.y<.94&&crown.x*side<0,'keep the head on the shoulder side')
    }
    assert(g.space.cast(g.p,1.23,g.aim.p,g.aim.y,.209)>.999)
    assert(Math.abs(g.aim.axis[1]+Math.sin(pitch))<1e-6)
    for(let i=0;i<45;i++){
      cam(v,g,1)
      assert(v.player.root.visible&&pos.distanceTo(v.cam.position)<.0001)
    }
  }
})

test('the shoulder eases past a gallery rail, a low cabinet and a grazing kitchen worktop',()=>{
  // Measured from the Arcades rooms in the survivor's local frame.
  for(const [h,r,a,b,yaw,pitch,clear] of [
    [1.108,.067,[.345,-.197],[5.442,-8.115],3.954,.52],
    [.913,.055,[.556,2.901],[.381,-.091],-.166,-.155],
    [.805,.055,[.407,-.552],[1.14,-2.224],3.916,-.155,true]
  ]){
    const g=world({mode:'explore'},flat(0,0,[{a,b,h,r,y:0}]))
    Object.assign(g,{walkView:false,room:{y:0},pitch,shoulder:1,torch:false,equip:{}})
    for(const hz of [30,60,120]){
      const sightFade=unit(0),v=fixture({root:new Object3D(),outfitMaterial:{uniforms:{sightFade}}})
      g.camYaw=yaw-.56
      cam(v,g)
      const visible=v.player.root.visible
      const home=v.cam.position.clone()
      const last=v.cam.position.clone()
      let partial=false
      for(let i=1;i<=hz;i++){
        g.camYaw=yaw-.56+Math.min(i,hz-i)*2.1/hz
        v.camera(g,1/hz)
        const gap=Math.max(0,Math.sqrt(segDist2(g.aim.p,a,b))-r)
        assert(Math.hypot(gap,Math.max(g.aim.y-h,0))>=.1,'protect the near plane')
        assert(last.distanceTo(v.cam.position)*hz<22,'avoid cutting to the wall')
        assert(Math.abs(g.aim.axis[1]+Math.sin(pitch))<1e-6,'preserve look direction')
        last.copy(v.cam.position)
        if(clear){
          assert(v.camDistance>1.38&&v.player.root.visible)
          assert.equal(sightFade.value,0,'a low worktop clears the body without a flash')
        }
        if(v.player.root.visible&&sightFade.value>0&&sightFade.value<1)partial=true
      }
      assert.equal(partial,!clear,'fade only for the rail and cabinet that reach the survivor')
      cam(v,g,78)
      assert.equal(v.player.root.visible,visible)
      assert.equal(sightFade.value,visible?0:1,'no lingering partial fade after turning back')
      assert(home.distanceTo(v.cam.position)<.0001)
      const still=v.cam.position.clone()
      v.camera(g,0)
      assert(still.distanceTo(v.cam.position)<.0001)
    }
  }
})

test('an accelerating turn anticipates a cabinet top between the sides of the record room',()=>{
  // Local edges of the low cabinet and taller shelving at the next
  // corner. A downward camera boom can meet the top before a side.
  const edges=[
    [[-.50756,.41581],[.35996,.36513],.948],
    [[.35996,.36513],[.41571,1.3195],.948],
    [[1.68112,.87939],[1.63995,.17459],1.785],
    [[1.63995,.17459],[2.26887,.13785],1.785]
  ].map(([a,b,h])=>({a,b,h,y:0,r:.055}))
  const g=world({mode:'explore'},flat(0,0,edges))
  Object.assign(g,{walkView:false,room:{y:0},pitch:-.155,torch:false,equip:{}})
  for(const hz of [30,60,120])for(const side of [-1,1]){
    const sightFade=unit(0),v=fixture({root:new Object3D(),outfitMaterial:{uniforms:{sightFade}}})
    v.settings.motion=false
    g.camYaw=-2.0107;g.shoulder=side
    cam(v,g)
    const home=v.cam.position.clone(),last=home.clone()
    let previous=sightFade.value,hidden=false
    for(let i=1;i<=hz*1.5;i++){
      g.camYaw=-2.0107+.95*(1-Math.cos(i/hz*Math.PI*4/3))
      v.camera(g,1/hz)
      const speed=last.distanceTo(v.cam.position)*hz
      assert(speed<23&&last.distanceTo(v.cam.position)<.5,'ease in ahead of the top')
      // During a two-frame fade at 30 Hz the last step can take the
      // rest of the coverage after the first 14/30 of the transition.
      assert(Math.abs(previous-sightFade.value)<(hz===30?.54:hz===60?.32:.19),'avoid cutting straight to invisible')
      for(const {a,b,h,r} of edges){
        const gap=Math.max(0,Math.sqrt(segDist2(g.aim.p,a,b))-r)
        assert(Math.hypot(gap,Math.max(g.aim.y-h,0))>=.1,'keep the lens clear')
      }
      hidden||=!v.player.root.visible
      previous=sightFade.value
      last.copy(v.cam.position)
    }
    assert(hidden)
    cam(v,g,90)
    assert.equal(sightFade.value,0)
    assert(home.distanceTo(v.cam.position)<.0001)
  }
})

test('short turns clear the top of a bookcase and release gently from the side of a rail',()=>{
  const shelf=[
    [[1.427,1.39161],[1.38582,.68682]],[[1.38582,.68682],[2.01475,.65008]]
  ].map(([a,b])=>({a,b,r:.055,y:0,h:1.785}))
  const rail=[{a:[2.45949,1.11036],b:[-2.24944,-1.92061],r:.067,h:1.108,y:0}]
  for(const edges of [shelf,rail]){
    const g=world({mode:'explore'},flat(0,0,edges))
    const v=fixture({root:new Object3D(),outfitMaterial:{uniforms:{sightFade:unit(0)}}})
    Object.assign(g,{walkView:false,room:{y:0},shoulder:-1,torch:false,equip:{}})
    const last=v.cam.position.clone()
    let corrected=false
    for(let i=0;i<=18;i++){
      if(edges===shelf){
        g.camYaw=i?-1.55691:-1.59182
        g.pitch=.52
      }else{
        const t=(120+i)/60
        g.camYaw=1.022+.46*t
        g.pitch=-.155+.59*Math.sin(3*t)
      }
      cam(v,g,i?1:60)
      if(i)assert(last.distanceTo(v.cam.position)<.325,'no jump when grazing the top edge')
      corrected||=v.orbit.distance<v.camDistance-.1
      last.copy(v.cam.position)
    }
    if(edges===rail)assert(corrected,'exercise the final near-plane correction')
    cam(v,g,90)
    last.copy(v.cam.position)
    cam(v,g,10)
    assert(last.distanceTo(v.cam.position)<.0001,'no oscillation against a stationary surface')
  }
})

test('a small step into the hide distance finishes the fade and never resurrects a hidden body',()=>{
  const wall={a:[-3,1.068],b:[3,1.068],r:.055,h:3,y:0}
  const g=world({mode:'explore'},flat(0,0,[wall]))
  Object.assign(g,{walkView:false,room:{y:0},pitch:0,camYaw:0,shoulder:1,torch:false,equip:{}})
  for(const hz of [30,60,120]){
    const sightFade=unit(0),v=fixture({root:new Object3D(),outfitMaterial:{uniforms:{sightFade}}})
    g.p=[0,0];cam(v,g)
    assert(v.camDistance>.8&&v.player.root.visible&&sightFade.value===0)
    g.p=[0,.025]
    let previous=0
    for(let i=0;i<Math.ceil(hz/14)+2;i++){
      v.camera(g,1/hz)
      assert(v.camDistance<.8)
      assert(sightFade.value>=previous&&sightFade.value-previous<=14/hz+1e-6)
      assert.equal(v.player.root.visible,sightFade.value<1)
      previous=sightFade.value
      v.camera(g,0)
      assert.equal(sightFade.value,previous)
    }
    assert.equal(previous,1)
    g.torch=true;cam(v,g,1)
    assert(!v.player.root.visible&&sightFade.value===0)
    g.torch=false;cam(v,g,1)
    assert(!v.player.root.visible&&sightFade.value===1)
    g.p=[0,0];cam(v,g)
    assert(v.player.root.visible&&sightFade.value===0)
    g.p=[0,.32];cam(v,g,1)
    assert(!v.player.root.visible,'hide immediately if there is no safe space')
  }
})

test('a nearly clear loft wall cannot alternate between two lens corrections',()=>{
  const wall={a:[3.65028,3.73678],b:[-1.34762,.5198],r:.055,y:0,h:3}
  const g=world({mode:'explore'},flat(0,0,[wall]))
  Object.assign(g,{walkView:false,room:{y:0},camYaw:6.1895874,pitch:.145,shoulder:1,torch:false,equip:{}})
  const v=fixture({root:new Object3D(),outfitMaterial:{uniforms:{sightFade:unit(0)}}})
  cam(v,g)
  assert(v.orbit.distance<v.camDistance)
  const still=v.cam.position.clone()
  for(let i=0;i<18;i++){
    v.camera(g,i===5?0:1/60)
    assert(still.distanceTo(v.cam.position)<.0001)
  }
})

test('a resting camera clears oblique furniture and releases the fade for props and sight changes',()=>{
  const a=[1.1344,-1.8674],b=[.1342,-.8945],r=.055
  const g=world({mode:'explore'},flat(0,0,[{a,b,r,y:0,h:1.329}]))
  const sightFade=unit(0),v=fixture({root:new Object3D(),outfitMaterial:{uniforms:{sightFade}}})
  Object.assign(g,{walkView:false,room:{y:0},camYaw:-2.851,pitch:-.155,shoulder:-1,torch:false,equip:{}})
  cam(v,g)
  assert(Math.sqrt(segDist2(g.aim.p,a,b))-r>=.105)
  assert(v.player.root.visible&&sightFade.value===0)
  const still=v.cam.position.clone()
  let casts=0
  const cast=g.space.cast.bind(g.space)
  g.space.cast=(...args)=>{casts++;return cast(...args)}
  cam(v,g,30)
  assert.equal(casts,30,'a stationary camera needs no prediction')
  assert(still.distanceTo(v.cam.position)<.0001)
  v.orbit.fade=sightFade.value=.6
  g.torch=true
  cam(v,g,1)
  assert.equal(sightFade.value,0)
  g.torch=false
  cam(v,g,1)
  assert.equal(sightFade.value,0)
  v.orbit.fade=sightFade.value=.6
  g.focus=true
  cam(v,g,1)
  assert.equal(v.orbit,null)
  assert.equal(sightFade.value,0)
})

test('interaction follows the rendered shoulder and pitch even with an unchanged heading',()=>{
  const t=flat()
  for(const side of [-1,1]){
    t.containers.push({p:[side*.46,-1.86],id:'top'+side,y:1.23,name:'High shelf',kind:'food'})
    t.containers.push({p:[side*.46,-1.86],id:'low'+side,y:.22,name:'Holdall',kind:'bag'})
  }
  const g=world({mode:'explore'},t),v=fixture()
  for(const side of [1,-1]){
    g.shoulder=side
    for(const pitch of [0,.5]){
      g.pitch=pitch
      cam(v,g)
      g.updateContext()
      assert.equal(g.prompt?.item.id,(pitch?'low':'top')+side)
      assert.equal(g.prompt.tier,0)
    }
  }
  g.interact()
  assert.equal(g.interaction.obj.id,'low-1')
})
test('interchangeable glass magnifies the central camera ray only at the eye and clears for reloads',()=>{
  const g=world({mode:'explore'}),v=fixture()
  g.use('warden')
  g.camYaw=.7;g.pitch=.3
  g.gunOptics={warden:'scope'}
  pressFocus(g,'mouse',0);cam(v,g)
  assert.equal(v.lensPower,0)
  liftFocus(g,'mouse',85);cam(v,g)
  for(const [key,power] of [['scope',4],['precision',8]]){
    g.gunOptics.warden=key;cam(v,g)
    assert.equal(v.lensPower,power)
    assert(Math.abs(Math.tan(v.settings.fov*Math.PI/360)/Math.tan(g.aim.fov*Math.PI/360)-power)<.001)
    assert(Math.abs(g.aim.axis[1]+Math.sin(g.pitch))<1e-6)
    assert(Math.abs(g.aim.axis[0]-Math.sin(g.camYaw)*Math.cos(g.pitch))<1e-6)
    g.reload={id:'warden'};cam(v,g)
    assert.equal(v.lensPower,0)
    assert(v.cam.fov>35)
    g.reload=null
  }
  g.gunOptics.warden='iron';cam(v,g)
  assert.equal(v.lensPower,0)
  assert(v.cam.fov>35)
})
test('all weapons move the camera ray with breathing and match the server, including 8× glass',()=>{
  const amplitudes=new Map()
  for(const id of gunIds){
    const g=world({mode:'explore'}),v=fixture()
    assert(selectGun(g,id))
    g.gunOptics[id]='precision'
    tap(g)
    const step=hold=>{
      g.update(1/60,{...input,run:hold})
      v.camera(g,1/60)
      const {axis}=g.aim
      g.aim=null
      const server=fieldRay(g,1.37).axis
      for(let j=0;j<3;j++)assert(Math.abs(server[j]-axis[j])<1e-6,id)
      return axis
    }
    for(let i=0;i<24;i++)step(false)
    const first=step(false)
    for(let i=0;i<24;i++)step(false)
    const point=step(false)
    const delta=Math.hypot(...first.map((n,i)=>n-point[i]))
    assert(delta>.0005&&delta<.02,id)
    amplitudes.set(id,delta)
    for(let i=0;i<10;i++)assert.deepEqual(step(true),point,id)
  }
  assert(amplitudes.get('warden')<amplitudes.get('comet'))
  assert(new Set(amplitudes.values()).size>95)
})
test('eye and shoulder move on distinct unobstructed camera paths without changing the player',()=>{
  const g=world({mode:'explore'}),v=fixture()
  g.use('warden')
  cam(v,g)
  const start=v.cam.position.clone()
  pressFocus(g,'key',10)
  cam(v,g)
  const over=v.cam.position.clone()
  assert(v.player.root.visible)
  assert(over.x>.51&&over.z>1.4&&over.z<start.z)
  liftFocus(g,'key',560)
  cam(v,g)
  assert(start.distanceTo(v.cam.position)<.002)
  tap(g)
  let last=v.cam.position.z
  for(let i=0;i<11;i++){
    cam(v,g,1)
    assert(v.cam.position.z<=last)
    last=v.cam.position.z
  }
  cam(v,g)
  assert(!v.player.root.visible)
  assert(v.cam.position.distanceTo(new V(0,1.569,0))<.0001)
  assert.deepEqual(g.aim.p,g.p)
  assert(v.cam.fov<39&&v.cam.fov>35)
  g.crouch=true
  cam(v,g);assert(Math.abs(v.cam.position.y-1.072)<.0001)
  assert.deepEqual(g.p,[0,0])
  g.crouch=false
  tap(g);cam(v,g)
  assert(start.distanceTo(v.cam.position)<.002)
})
test('every camera sees a prompt kick and a full recovery that preserves concurrent look input',()=>{
  for(const type of ['free','shoulder','eye'])for(const id of gunIds){
    const g=world({mode:'explore'}),v=fixture()
    assert(selectGun(g,id),id)
    if(type==='eye')tap(g)
    if(type==='shoulder')pressFocus(g,'mouse',0)
    cam(v,g)
    const y0=g.aim.axis[1],start=g.pitch
    g.horde.shoot();cam(v,g,1)
    const scale=starterIds.includes(id)?1:guns[id].kick/.056
    assert(g.aim.axis[1]>y0+.014*scale,id+' immediate '+type)
    g.time+=.048;cam(v,g,1)
    assert(g.aim.axis[1]>y0+.042*scale,id+' peak '+type)
    assert.equal(g.pitch,start)
    g.pitch-=.13;g.camYaw+=.31
    g.time+=.67;cam(v,g,1)
    assert(Math.abs(g.aim.axis[1]+Math.sin(start-.13))<1e-6)
    assert.equal(g.camYaw,.31)
    assert.equal(g.pitch,start-.13)
  }
})
test('motion setting suppresses lens movement without removing gameplay cost',()=>{
  const v=fixture(),g=world()
  v.settings.motion=false
  g.use('courier')
  tap(g);cam(v,g)
  const before=g.aim.axis
  g.horde.shoot();g.time+=.05
  cam(v,g,1)
  assert.equal(g.loaded.courier,9)
  assert.deepEqual(g.aim.axis,before)
})
test('reduced motion stabilises sprint, crowd pressure and contact without changing the photo lens',()=>{
  const g=world(),v=fixture()
  v.settings.motion=false
  g.pitch=.1;g.camYaw=.4
  cam(v,g,180)
  const axis=g.aim.axis,fov=v.cam.fov
  g.speed=6;g.horde.pressure=9;g.time=.041
  g.melee.event={at:0,kind:'guard',side:.6}
  g.effects.blasts.push({time:0,p:[1,1],size:1})
  cam(v,g,25)
  assert.deepEqual(g.aim.axis,axis)
  assert(Math.abs(fov-v.cam.fov)<1e-6)
  assert.equal(v.cam.rotation.z,0)
  g.photo={base:g.y,lift:1.34,distance:3.7,fov:39,blur:0}
  cam(v,g,1)
  assert.equal(v.cam.fov,39)
  assert.equal(v.cam.rotation.z,0)
})
async function load(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},name,{root,mesh,animations})
}
// Locate each iris on the finished wardrobe mesh using the face atlas,
// independently of the camera's estimate from the head joint.
function iris(player,side){
  const mesh=player.clothes,{finish}=mesh.geometry.attributes
  const female=player.name==='female-mechanic'
  const x=female?450+180*side:1342+181*side,y=female?254:232
  let index=-1,error=Infinity
  for(let i=0;i<finish.count;i++){
    if(finish.getX(i)>-4)continue
    const d=(finish.getZ(i)*1774+x)**2+(finish.getW(i)*887-y)**2
    if(d<error){error=d;index=i}
  }
  assert(error<30**2)
  return mesh.getVertexPosition(index,new V()).applyMatrix4(mesh.matrixWorld)
}
test('My portrait frames the fitted eyes at rest, walking and sprinting after an origin shift',async()=>{
  for(const outfit of Object.keys(outfits)){
    const player=await load(outfit),view=fixture(player),floor=flat(1,-1)
    floor.heights.fill(37)
    const g=world({mode:'explore',outfit},floor),scene=Object.create(g)
    view.origin=[128,-128];g.p=view.origin.slice();g.y=37;g.camYaw=g.yaw=1.27
    const photo=scene.photo=Object.assign(Object.create(Photo.prototype),{game:g,scene,view,update(){}})
    for(const keys of [input,{...input,w:true,slow:true},{...input,w:true,run:true}]){
      for(let i=0;i<72;i++){
        g.update(1/60,keys)
        view.pos(g.p,g.y,player.root.position)
        player.pose(g,g.time,1/60)
      }
      if(keys.w)assert(keys.run?g.speed>5:g.speed>1&&g.speed<2)
      player.root.updateMatrixWorld(true)
      const eyes=iris(player,-1).lerp(iris(player,1),.5)
      const focused=()=>{
        view.camera(scene,0)
        const depth=-eyes.clone().applyMatrix4(view.cam.matrixWorldInverse).z
        assert(Math.abs(view.screen.portraitLens.value.x-depth)<.01,outfit+' focus at '+g.speed)
      }
      photo.frame('portrait');focused()
      const p=eyes.clone().project(view.cam)
      assert(Math.abs(p.x)<.01&&p.y>.28&&p.y<.43,outfit+' eye line at '+g.speed)
      // Keep focus after a manual orbit, a height change and a nearby wall.
      scene.camYaw+=1.1;scene.pitch=.53;photo.lift-=.08;photo.distance=2
      scene.space=Object.assign(Object.create(g.space),{cast:()=>.7})
      focused()
      assert.equal(view.camDistance,1.4)
      assert.equal(view.cam.rotation.y,-scene.camYaw)
      assert.equal(view.cam.rotation.x,-scene.pitch)
      delete scene.space
    }
    // Switching subjects must also release the player's focal plane.
    g.partner={p:[128,-128],y:37,yaw:.6};view.friend=player
    for(const kind of ['companion','pair']){
      photo.frame(kind);view.camera(scene,0)
      assert.equal(view.screen.portraitLens.value.x,view.camDistance-.135)
    }
  }
})
function armBounds(eyeView){
  const {arms,cam}=eyeView
  const vertices=new Set(arms.geometry.index.array)
  const drop=arms.geometry.attributes.sleeveDrop
  const p=new V()
  let count=0,left=0,right=0,top=-Infinity,clearance=Infinity
  for(const i of vertices){
    p.fromBufferAttribute(arms.geometry.attributes.position,i)
    arms.applyBoneTransform(i,p).applyMatrix4(arms.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
    // Match the eye-only shoulder offset in the shared vertex program.
    const w=drop.getX(i)
    p.x-=w*.105*drop.getY(i);p.y-=w*.574;p.z+=w*.037
    p.applyMatrix4(cam.projectionMatrix)
    assert([p.x,p.y,p.z].every(Number.isFinite))
    if(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1){
      assert(w<.99,'exposed shoulder edge')
      count++
      if(p.x<0)left++
      else right++
      top=Math.max(p.y,top)
      clearance=Math.min(clearance,Math.hypot(p.x,p.y))
    }
  }
  return {count,left,right,top,clearance}
}
test('eye and cockpit sleeves follow outfit changes without replacing the animation rig',async()=>{
  const player=await load('hiker'),view=fixture(player),source=new Mesh()
  const eye=view.eyeView,cabin=new Cockpit()
  view.scene=new Object3D()
  cabin.fascia={fit(){},update(){}}
  const g={wardrobe:dress(1),equip:{},cockpit:true,driving:'demo',vehicles:{demo:{model:1}}}
  const refit=()=>{
    fitSurvivor(player,g)
    eye.attach(player,source)
    cabin.sync(view,g)
    cabin.sit(view,g)
    for(const arms of [eye.arms,cabin.arms]){
      assert.equal(arms.skeleton,player.clothes.skeleton)
      assert.equal(arms.geometry.attributes.position,player.clothes.geometry.attributes.position)
      assert.equal(arms.geometry.attributes.dye,player.clothes.geometry.attributes.dye)
      assert(arms.geometry.index.count>0)
    }
    assert.equal(cabin.arms.material,player.clothes.material)
    assert(!cabin.arms.geometry.attributes.sleeveDrop)
    assert(!player.clothes.material.defines.EYE_SLEEVE)
  }
  refit()
  const eyeArms=eye.arms,cabinArms=cabin.arms
  let released=0
  for(const arms of [eyeArms,cabinArms])arms.geometry.addEventListener('dispose',()=>released++)
  refit()
  assert.equal(eye.arms,eyeArms)
  assert.equal(cabin.arms,cabinArms)
  g.equip.hands='found_mittens'
  refit()
  assert.notEqual(eye.arms,eyeArms)
  assert.notEqual(cabin.arms,cabinArms)
  assert.equal(released,2)
  assert.equal(view.scene.children.length,1)
  assert.equal(eye.arms.material,eyeArms.material)
})
for(const outfit of Object.keys(outfits)){
  test(outfit+' projects the fitted sleeves and held prop through the eye pose, arc and origin shift',async()=>{
    const player=await load(outfit)
    const v=fixture(player),e=v.eyeView
    for(const id of review){
      const g=world({mode:'explore',outfit})
      player.reset()
      assert(selectGun(g,id),id)
      tap(g);render(v,g,45)
      assert(e.active&&!player.root.visible)
      assert.equal(e.arms.skeleton,player.mesh.skeleton)
      assert.equal(e.arms.material.defines.TAILORED,1)
      assert.equal(e.arms.material.defines.EYE_SLEEVE,1)
      assert.equal(e.arms.material.uniforms.fabric,player.clothes.material.uniforms.fabric)
      assert.equal(e.arms.geometry.attributes.position,player.clothes.geometry.attributes.position)
      assert(e.arms.geometry.attributes.sleeveDrop)
      assert.equal(e.prop.material,propGeometry.get(id).material)
      assert(e.arms.geometry.index.count<player.clothes.geometry.index.count*.5)
      const box=armBounds(e)
      assert(box.count>90&&box.top<.04,JSON.stringify({id,...box}))
      const fit=weaponFit(id)
      const tip=new V(...fit.muzzle).applyMatrix4(e.prop.matrixWorld).project(e.cam)
      // Keep bulky pieces off the centreline. In particular, the minigun's
      // rear casing used to obscure the entire target even at rest.
      assert(Math.abs(tip.x)<(fit.tube||id==='fw100'?.19:.04)&&tip.y>-.2&&tip.y<.02,JSON.stringify({id,tip}))
      if(id==='fw100'){
        const pos=e.prop.geometry.attributes.position,p=new V()
        for(let i=0;i<pos.count;i++){
          p.fromBufferAttribute(pos,i).applyMatrix4(e.prop.matrixWorld).project(e.cam)
          assert(Math.hypot(p.x,p.y)>.032,JSON.stringify({id,p}))
        }
      }
      if(fit.optic!=='iron')for(const z of [0,fit.muzzle[2]]){
        const bore=new V(0,fit.sight,z).applyMatrix4(e.prop.matrixWorld).project(e.cam)
        assert(Math.hypot(bore.x,bore.y)<.006,JSON.stringify({id,bore}))
      }
      const hand=e.prop.position.clone().project(e.cam)
      g.horde.shoot();render(v,g,4)
      const kicked=e.prop.position.clone().project(e.cam)
      assert(kicked.distanceTo(hand)>.02,id+' kick '+kicked.distanceTo(hand))
      render(v,g,8)
      assert(reloadField(g))
      render(v,g,Math.round(guns[id].reload*32))
      const clasp=e.prop.position.clone().project(e.cam)
      assert(clasp.distanceTo(hand)>.12)
      assert(armBounds(e).count>0)
      const work=Math.round(guns[id].reload*15)
      render(v,g,work)
      const working=armBounds(e)
      assert(working.clearance>.045,JSON.stringify({id,...working}))
      v.origin=[128,-128];g.pitch=.98;g.camYaw=-1.09
      render(v,g,Math.round(guns[id].reload*35)-work)
      assert(!g.reload&&g.loaded[id]===guns[id].size)
      assert(e.prop.position.clone().project(e.cam).distanceTo(hand)<.05)
      const box2=armBounds(e)
      assert(box2.count>90&&box2.top<.04,JSON.stringify({id,...box2}))
      releaseFocus(g);render(v,g,25)
      assert(!e.active&&player.root.visible)
    }
  })
}

test('leaving the vehicle switches off both directions of dynamic light on the next frame',()=>{
  const g=world({mode:'explore'}),view=fixture()
  g.vehicles.demo={id:'demo',p:g.p.slice(),y:0,model:1,u:[0,-1],pitch:.092,yaw:0,gear:-1,headlights:true,highBeam:true}
  g.driving='demo';g.cockpit=true
  cam(view,g,1)
  const {beams,rearLamps,beamDirection}=view.uniforms
  assert.equal(beams.value.w,2);assert.equal(rearLamps.value.w,1)
  assert.ok(beamDirection.value.y>0)
  g.driving=null
  cam(view,g,1)
  assert.equal(beams.value.w,0);assert.equal(rearLamps.value.length(),0)
})
