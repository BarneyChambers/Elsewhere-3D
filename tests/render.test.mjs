import test from 'node:test'
import assert from 'node:assert/strict'
import {LampPool} from '../src/local-lights.js'
import {doorLeaf,porchCamera} from '../src/door-leaf.js'
import {doorHandle,doorHeight,doorSwing} from '../src/interaction.js'
import {STRIDE,T} from '../src/mesh.js'
import {patchBounds} from '../src/meadow.js'
import {Matrix4,PerspectiveCamera,OrthographicCamera,Vector3,Vector4,LinearFilter,LessEqualCompare,WebGLRenderTarget,DepthTexture} from 'three'
import {View,doorInView,ground,placeSun,followRoom,walkView,shadowTarget,companionFade} from '../src/renderer.js'
import {groundInk,resolveSurface} from '../src/ground.js'
import {photoOrbit} from '../src/orbit.js'
import {world,flat} from './fixture.mjs'

test('marker projection uses one view transform and returns independent results after origin shifts',()=>{
  const view=Object.create(View.prototype),cam=view.cam=new PerspectiveCamera(67,1.6,.065,400)
  cam.position.set(4,12,-3);cam.lookAt(4,12,-6);cam.updateMatrixWorld()
  const expected=[],actual=[],set=view.pos.bind(view)
  const probes=new Set()
  view.pos=(...args)=>{
    const v=set(...args)
    probes.add(v)
    return v
  }
  for(const origin of [[0,0],[2e6,-6e6]]){
    view.origin=origin
    for(const [x,y,z] of [[4,12,2],[4,12,-3.08],[4,12,-3.11],[-15,9,-53],[105,28,-120]]){
      const p=[origin[0]+x,origin[1]+z],v=set(p,y),d=-v.clone().applyMatrix4(cam.matrixWorldInverse).z
      v.project(cam)
      expected.push(d<.1?null:{x:(v.x+1)*.5,y:(1-v.y)*.5,d})
      actual.push(view.project(p,y))
    }
  }
  assert.deepEqual(actual,expected)
  assert.equal(probes.size,1)
})

test('both faces of a swinging entrance present a real lever at the hand target',()=>{
  for(const [store,front] of [[false],[true],[true,'salon'],[true,'jeweller'],[true,'dining']]){
    const f={w:store?1.83:1.42,a:[0,0],out:[0,1],u:[1,0],y:0}
    const {data,indices}=doorLeaf(store,0x466260,front)
    assert(data.every(Number.isFinite)&&indices.length<420*3)
    assert(indices.every(i=>i<data.length/STRIDE))
    let grip=0
    for(let k=0;k<data.length;k+=STRIDE){
      assert(data[k]>=-.001&&data[k]<=f.w+.001)
      assert(data[k+1]>=-.001&&data[k+1]<=doorHeight+.001)
      assert(Math.abs(data[k+2])<.16)
      if(data[k+8]===T.brass&&Math.abs(data[k+2])>.1)grip++
    }
    assert(grip>12)
    for(const side of [-1,1])for(const opening of [0,.23,.77,1]){
      const {p,y}=doorHandle(f,opening,side),angle=doorSwing*opening
      const axes=[1,1,1].map(()=>[Infinity,-Infinity])
      for(let i=0;i<data.length;i+=STRIDE)if(data[i+2]*side>.095&&data[i+8]===T.brass){
        const x=data[i],z=data[i+2]
        const a=[x*Math.cos(angle)+z*Math.sin(angle),data[i+1],z*Math.cos(angle)-x*Math.sin(angle)]
        for(let j=0;j<3;j++){axes[j][0]=Math.min(axes[j][0],a[j]);axes[j][1]=Math.max(axes[j][1],a[j])}
      }
      ;[p[0],y,p[1]].forEach((value,i)=>assert(value>=axes[i][0]-.001&&value<=axes[i][1]+.001))
    }
  }
})

test('the photo orbit keeps the subject in view against a wall, rock or slope',()=>{
  for(const s of [
    {a:[-.83,.55],b:[.83,.55],y:0,h:3,r:.061},
    {a:[0,1.72],b:[0,1.72],y:0,h:1.58,r:1.29}
  ]){
    const g=world({},flat(0,0,[s]))
    g.photo={}
    const lens=photoOrbit(g,g.p,1.15,0,.1,3.88)
    assert(lens.reach>1,'obstructed distance '+lens.reach)
    const clear=photoOrbit(g,g.p,1.15,Math.PI,.12,4.37)
    assert.equal(clear.reach,4.37)
    assert.equal(clear.h,Math.PI)
    assert.equal(clear.pitch,.12)
    g.space.ground=p=>Math.exp(-((p[1]+2)**2)*7)*2.1
    const hill=photoOrbit(g,g.p,1.15,Math.PI,.12,4.37)
    assert(hill.reach<4.37||hill.pitch>.12||hill.h!==Math.PI)
  }
})

test('grass patches meet on tile edges and have a constant area budget',()=>{
  assert.equal(patchBounds(0,0,0),null)
  assert.equal(patchBounds(104,0,2),null)
  for(const quality of [1,2]){
    const sides=quality===2?546:340
    const a=patchBounds(63,64,quality),b=patchBounds(-65,64,quality)
    assert.equal(a.l+a.cols,sides)
    assert.equal(b.l,0)
    assert.equal(b.b+b.rows,sides)
    assert.equal(b.step*sides,128)
    for(let x=-62;x<=69;x+=2){
      const patch=patchBounds(x,12,quality)
      assert(patch.cols*patch.rows<40000)
      assert(patch.cols>0&&patch.rows>0)
      assert(patch.l>=0&&patch.l+patch.cols<=sides)
    }
  }
})
test('an open leaf is hidden only if it obstructs the camera or player',()=>{
  const door={f:{a:[5,5],w:1.42},mesh:{rotation:{y:-Math.PI/2}}}
  assert(doorInView(door,[4,6],[7,6]))
  assert(doorInView(door,[3,5],[4.9,5]))
  assert(!doorInView(door,[2,1],[7,3]))
  assert(!doorInView(door,[4,6],[4,7]))
})

test('the shoulder camera comes out in front of the lintel before the garden climb can bury it',()=>{
  const f={p:[0,0],u:[1,0],out:[0,1],w:1.42,y:15.27}
  const sight=(height,x=.17)=>porchCamera(f,[x,3.23],f.y+height,[x,-.15],.04,1)
  assert.equal(sight(1.32),1,'normal walk through')
  assert.equal(sight(2.4,3),1,'other bay')
  assert.equal(sight(5.5),1,'floor above')
  assert.ok(sight(2.44)*3.38<2.22,'does not sit inside porch')
  assert.ok(sight(1.96)<1&&sight(1.96)>sight(2.44),'takes up distance before contact')
  assert.equal(porchCamera(f,[0,3],f.y+2.42,[0,4],0,.92),.92)
  assert.equal(porchCamera(f,[0,3],f.y+2.42,[0,-.4],0,.28),.28)
})

test('terrain metadata follows repaired material IDs, including short rows and fast runs',()=>{
  for(const size of [1,3,8,27,128]){
    const mask=new Uint8Array(size*size*4),sector={}
    for(let i=0;i<size*size;i++)mask[i*4]=i%19?groundInk((i>>3)%32):i&255
    mask[mask.length-4]=groundInk(5)
    resolveSurface(mask,size,sector)
    let expected=0
    for(let i=0;i<mask.length;i+=4)expected|=1<<(mask[i]>>3)
    assert.equal(sector.terrainMaterials,expected)
  }
})

// Observe real pass selection and the uniform seen by the colour render.
// Only unrelated scene setup and the WebGL driver are replaced.
function mirrorScene(){
  const cam=new PerspectiveCamera(57,16/9,.065,8200)
  cam.position.y=1.6;cam.updateMatrixWorld()
  const d=flat(),group={visible:true,position:new Vector3()}
  const floor={geometry:ground(d),visible:true},events=[],render={}
  const noop=()=>{},other={sync:noop,update:noop,draw:noop,sit:noop,hideBody:noop,colourPass:noop,
    drawSecondary:(v,c)=>v.gl.render(v.scene,c)}
  const view=Object.assign(Object.create(View.prototype),{
    cam,refCam:cam.clone(),scene:{updateMatrixWorld:noop},frame:{},reflect:{},quality:2,lastQ:2,count:0,
    settings:{quality:2},origin:[0,0],tiles:new Map([[d.key,{group,floor,d}]]),
    uniforms:{wet:{value:.117},directSun:{value:0},roomLamp:{value:{}},beams:{value:{}},
      reveal:{value:{}},inWater:{},mirrorOn:{value:0},mirrorPV:{value:new Matrix4()}},
    sync:noop,camera:noop,atmosphere:noop,crowd:other,eyeView:other,cockpit:other,gear:other,
    props:other,plumes:other,impact:other,traces:other,roadEffects:other,stairShade:other,
    gl:{info:{render,reset(){render.calls=render.triangles=0}},
      setRenderTarget(t){this.target=t},
      render(scene,camera){
        if(this.target===view.reflect){
          assert.equal(camera,view.refCam)
          events.push('mirror');render.calls+=25;render.triangles+=412
        }else if(this.target===view.frame)events.push(view.uniforms.mirrorOn.value?'reflected':'sky')
        else events.push('screen')
      }}
  })
  const game={p:[0,0],space:{height:()=>0}}
  const draw=(dt=1/60)=>{
    events.length=0
    view.draw(game,dt)
    return events.join(' ')
  }
  return {view,game,d,group,draw}
}

test('the High mirror only skips frames with no possible terrain receiver',()=>{
  const {view,d,draw}=mirrorScene()
  for(const material of [0,1,2,6,7,8,9,10,12,14,16,17,18,19]){
    d.terrainMaterials=1<<material
    view.uniforms.wet.value=1
    assert.equal(draw(),'sky screen','non-receiver '+material)
    assert.equal(view.mirrorPass,'culled')
    assert.equal(view.mirrorCalls,0)
  }
  for(const material of [3,4,5,11,13,15,20,21,22,23,24,25,26,27,28,29,30,31]){
    d.terrainMaterials=1<<material
    view.uniforms.wet.value=material===5?0:1
    assert.equal(draw(),'mirror reflected screen','receiver '+material)
    assert.equal(view.mirrorCalls,25)
    assert.equal(view.mirrorTriangles,412)
    d.terrainMaterials=1<<1
    assert.equal(draw(),'sky screen')
    assert.equal(view.mirrorTriangles,0)
  }
  // The bank pass can add open water, tidal cells and floodplain after repair.
  d.bands=new Uint8Array([3,110,2])
  assert.equal(draw(),'mirror reflected screen')
  delete d.bands
  assert.equal(draw(),'sky screen')
  delete d.terrainMaterials
  assert.equal(draw(),'mirror reflected screen','unknown sector stays conservative')
})

test('reflection reuse survives snow, turns, world rebasing, photos and room changes',()=>{
  const {view,game,group,d,draw}=mirrorScene()
  d.terrainMaterials=1<<4
  view.uniforms.wet.value=.06
  assert.equal(draw(),'mirror reflected screen','snow does not rule out a wet road')
  assert.equal(draw(),'reflected screen')
  assert.equal(view.mirrorPass,'reused')
  assert.equal(view.mirrorCalls,0)
  assert.equal(draw(),'reflected screen','stable land view can reproject once more')
  assert.equal(draw(),'mirror reflected screen')
  group.position.z=128
  assert.equal(draw(),'sky screen','only receiver is behind the camera')
  view.cam.rotation.y=Math.PI;view.cam.updateMatrixWorld()
  assert.equal(draw(),'mirror reflected screen')
  view.origin[0]+=128
  assert.equal(draw(),'mirror reflected screen','never project a previous sector origin')
  game.room={}
  assert.equal(draw(),'sky screen')
  assert.equal(view.mirrorPass,'off')
  game.room=null
  assert.equal(draw(),'mirror reflected screen')
  game.flight={}
  assert.equal(draw(),'sky screen')
  game.flight=null
  game.photo={}
  d.terrainMaterials=1<<1
  assert.equal(draw(),'mirror reflected screen')
  assert.equal(draw(),'mirror reflected screen')
  view.settings.quality=view.quality=view.lastQ=1
  assert.equal(draw(),'sky screen')
})

test('the helm mirror follows mean water elevation, abandons stale frames on view jumps and switches off below water',()=>{
  const {view,game,d,draw}=mirrorScene()
  d.terrainMaterials=1<<5
  game.helm={waterY:0}
  game.space.height=()=>13
  assert.equal(draw(),'mirror reflected screen')
  assert.ok(Math.abs(view.refCam.position.y+1.592)<1e-7)
  assert.equal(draw(),'reflected screen')
  assert.equal(draw(),'mirror reflected screen')
  view.cam.position.z-=5.8
  assert.equal(draw(),'mirror reflected screen')
  view.cam.rotation.y+=.21
  assert.equal(draw(),'mirror reflected screen')
  game.helm.waterY=.72
  assert.equal(draw(),'mirror reflected screen')
  view.uniforms.immersion={value:{x:.32}}
  assert.equal(draw(),'sky screen')
  view.uniforms.immersion.value.x=0
  assert.equal(draw(),'mirror reflected screen')
  game.helm=null
  assert.equal(draw(),'mirror reflected screen')
})

test('adaptive effects change mirror and shader while preserving draw range, frame allocation and photo quality',()=>{
  const {view,game,d,draw}=mirrorScene()
  Object.assign(view.settings,{adaptive:true,adaptiveEffects:true})
  Object.assign(view.uniforms,{quality:{value:2},drawLimit:{value:258}})
  view.resize=()=>assert.fail('the adaptive scene uses the current pixel budget')
  d.terrainMaterials=1<<4
  view.adaptiveStep=1
  assert.equal(draw(),'sky screen')
  assert.equal(view.mirrorPass,'off')
  assert.equal(view.quality,1)
  assert.equal(view.uniforms.quality.value,1)
  assert.equal(view.uniforms.drawLimit.value,258)
  view.adaptiveStep=2
  draw()
  assert.equal(view.quality,0)
  assert.equal(view.uniforms.drawLimit.value,258)
  for(const key of ['photo','benchmark']){
    game[key]={}
    draw()
    assert.equal(view.quality,2)
    assert.equal(view.uniforms.drawLimit.value,258)
    assert.equal(view.mirrorPass,'drawn')
    game[key]=null
    draw()
    assert.equal(view.quality,0)
  }
  view.settings.adaptiveEffects=false
  draw()
  assert.equal(view.quality,2)
  assert.equal(view.uniforms.quality.value,2)
  assert.equal(view.mirrorPass,'drawn')
  view.settings.adaptiveEffects=true;view.settings.adaptive=false
  draw()
  assert.equal(view.quality,2)
  assert.equal(view.settings.quality,2)
  for(const [preset,range] of [[1,216],[0,146]]){
    view.settings.quality=preset
    view.applyQuality(0)
    assert.equal(view.uniforms.drawLimit.value,range)
    assert.equal(view.uniforms.quality.value,0)
  }
})

test('a resize keeps the previous survivor mask out of early reflections until its next draw',()=>{
  const {view,game,d,draw}=mirrorScene()
  d.terrainMaterials=1<<4
  view.canvas={clientWidth:1920,clientHeight:1080,dataset:{}}
  view.player={root:{visible:true}}
  view.gl.setSize=()=>{}
  view.screen={pixel:{value:new Vector3()}}
  const mask=view.bodyPass=new WebGLRenderTarget(4,4,{depthTexture:new DepthTexture(4,4)})
  view.frame=new WebGLRenderTarget(4,4)
  view.reflect=new WebGLRenderTarget(4,4)
  const u=view.uniforms
  Object.assign(u,{quality:{},drawLimit:{},screenHeight:{},reveal:{value:new Vector3()},
    actorDepth:{value:mask.depthTexture},actorColor:{value:mask.texture}})
  const render=view.gl.render
  const passes=[]
  view.gl.render=function(scene,camera){
    if(this.target===view.reflect)passes.push('reflection')
    if(this.target===mask)passes.push('survivor')
    if(this.target===view.frame)passes.push('scene')
    render.call(this,scene,camera)
  }
  for(const scale of [1,.86,.67,.91,1]){
    view.scale=scale
    view.resize()
    assert.equal(mask.width,Math.ceil(Math.round(1920*scale)*.55))
    assert.equal(mask.height,Math.ceil(Math.round(1080*scale)*.55))
    // Three can allocate a depth texture merely by binding a sampler,
    // even if the shader branch that reads the previous size is off.
    assert.equal(u.actorDepth.value,null)
    assert.equal(u.actorColor.value,null)
    view.pressure=0;game.immersion=0
    passes.length=0;draw()
    assert.deepEqual(passes,['reflection','scene'])
    assert.equal(u.actorDepth.value,null)
    if(scale<.9)game.immersion=.3
    else view.pressure=.72
    passes.length=0;draw()
    assert.deepEqual(passes,['survivor','scene'])
    assert.equal(u.actorDepth.value,mask.depthTexture)
    assert.equal(u.actorColor.value,mask.texture)
  }
  mask.dispose();view.frame.dispose();view.reflect.dispose()
})

test('sun and local lights compare receiver depth before filtering the four neighbouring texels',()=>{
  for(const size of [2048,768]){
    const target=shadowTarget(size)
    assert.equal(target.width,size)
    assert.equal(target.height,size)
    assert.equal(target.depthTexture.compareFunction,LessEqualCompare)
    assert.equal(target.depthTexture.minFilter,LinearFilter)
    assert.equal(target.depthTexture.magFilter,LinearFilter)
    assert.equal(target.depthTexture.generateMipmaps,false)
    target.dispose()
  }
})

test('fixed sun projects substeps onto the same texel grid through a 128 metre sector rebase',()=>{
  const camera=new OrthographicCamera(-40,40,40,-40,1,321)
  const sun=new Vector3(.41,.65,.23).normalize(),ref=7731712
  const sample=(step,angle=sun)=>{
    const origin=[ref+(step<0?0:128),-ref]
    const p=new Vector3(ref+64+step-origin[0],9.23,1.3)
    placeSun(camera,p,origin,angle,2048)
    const sample=new Vector3(ref+62-origin[0],10.33,5).project(camera)
    return [sample.x*1024,sample.y*1024]
  }
  const first=sample(-1.5)
  for(let n=-149;n<170;n++){
    const p=sample(n*.01)
    for(let k=0;k<2;k++)assert(Math.abs((p[k]-first[k])-Math.round(p[k]-first[k]))<1e-5)
  }
  const a=sample(1.7)
  const b=sample(1.7,new Vector3(.410002,.65,.23).normalize())
  assert(Math.hypot(a[0]-b[0],a[1]-b[1])<.02)
})

test('a companion crosses the shoulder smoothly without hiding targets or other floors',()=>{
  for(const yaw of [0,1.23,-2.94])for(const shoulder of [-1,1]){
    const x=Math.sin(yaw),z=-Math.cos(yaw)
    const point=(depth,offset=0,y=0)=>new Vector3(11+depth*x-z*offset,223+y,-14+depth*z+x*offset)
    const eye=point(0,0,1.84),axis=new Vector3(x,-.18,z).normalize()
    const player=point(3.38,shoulder*.46)
    const amount=(depth,offset=0,y=0)=>companionFade(eye,axis,player,point(depth,offset,y))
    assert.equal(amount(1.15),1)
    assert.equal(amount(1.15,.5*shoulder),1)
    assert.equal(amount(1.15,1.11*shoulder),0)
    assert.equal(amount(3.3),0)
    assert.equal(amount(5.2),0)
    for(const floor of [-2.54,2.54])assert.equal(amount(1.15,0,floor),0)
    let last=1
    for(let i=1;i<65;i++){
      const fade=amount(1.15,i*.02*shoulder)
      assert(fade<=last&&last-fade<.08)
      last=fade
    }
    assert.equal(last,0)
    assert.equal(companionFade(eye,axis,point(0),point(1.2)),0)
  }
})
test('the follow camera blends both shoulder and distance through a threshold without forcing a motion-off sway',()=>{
  const state={}
  followRoom(state,false,false,1/60,true)
  assert.equal(state.length,3.38)
  const before=state.side
  followRoom(state,true,false,1/60,true)
  assert(state.side<before&&state.side>before-.055)
  assert(state.length>3.10&&state.length<3.38)
  for(let i=0;i<40;i++)followRoom(state,true,true,1/60,true)
  assert(Math.abs(state.length-1.681)<.005&&Math.abs(state.side-.141)<.005)
  followRoom(state,false,false,1/30,false)
  assert.equal(state.side,.46)
  assert.equal(state.length,3.38)
})

test('camp framing eases out to see the footprint and can snap back with camera motion disabled',()=>{
  const state={}
  followRoom(state,false,false,1/60,true)
  assert.equal(state.placing,0)
  followRoom(state,false,false,1/60,true,true)
  assert(state.placing>0&&state.placing<.3)
  for(let i=0;i<50;i++)followRoom(state,true,false,1/60,true,true)
  assert(state.placing>.999)
  for(let i=0;i<50;i++)followRoom(state,true,false,1/60,true,false)
  assert.equal(state.placing,0)
  followRoom(state,false,false,1/60,false,true)
  assert.equal(state.placing,1)
  followRoom(state,false,false,1/60,false)
  assert.equal(state.placing,0)
})

test('six local lamps fade in place across a sector rebase and never jump to a new position at full strength',()=>{
  const pool=new LampPool(),vectors=()=>({value:Array.from({length:6},()=>new Vector4())})
  const u={pools:vectors(),paintLight:vectors(),lampBounds:vectors(),day:{value:0}}
  const g={p:[62,0],y:55,time:1}
  const sources=Array.from({length:7},(_,i)=>({p:[60+2*i,0],y:58,kind:'lamp'}))
  const origin=[0,0]
  const step=dt=>{g.time+=dt;pool.write(u,sources,g,origin)}
  const visible=()=>u.pools.value.filter(v=>v.w>0).map(v=>v.x+origin[0])
  step(1/60)
  assert.deepEqual(visible().sort(),[60,62,64,66,68,70])
  const initial=visible()
  g.p=[64.3,0];origin[0]=128;sources.reverse()
  step(1/60)
  assert.deepEqual(visible(),initial)
  g.p[0]=70
  const brightest=u.pools.value.find(v=>v.x===-68)
  const full=brightest.w
  step(1/60)
  assert(brightest.w>0&&brightest.w<full)
  assert.equal(brightest.x,-68)
  const frozen=brightest.w
  step(0)
  assert.equal(brightest.w,frozen)
  for(let i=0;i<28;i++)step(1/60)
  assert.deepEqual(visible().sort(),[62,64,66,68,70,72])
  assert(u.pools.value.every(v=>v.w===full))
  sources.length=0
  g.p[0]+=192
  step(1/60)
  assert.deepEqual(visible(),[])
})

test('room light bounds are floor-specific and share the same origin as the lamp',()=>{
  const pool=new LampPool(),vectors=()=>({value:Array.from({length:6},()=>new Vector4())})
  const u={pools:vectors(),paintLight:vectors(),lampBounds:vectors(),day:{value:0}}
  const g={p:[573,-326],y:250,time:0}
  const room={p:[573,-325],y:252.32,kind:'room',bounds:[570,-329,577,-322],floor:250}
  pool.write(u,[room],g,[512,-384])
  assert.deepEqual(u.lampBounds.value[0].toArray(),[58,55,65,62])
  assert(Math.abs(u.paintLight.value[0].w+2.32)<1e-6)
  assert(u.pools.value[0].w>0)
  assert(u.pools.value.slice(1).every(v=>v.w===0))
})

test('the optional Explore walk camera has no shoulder obstruction and yields to other cameras',()=>{
  const g={mode:'explore',walkView:true,equip:{}}
  assert(walkView(g))
  for(const state of ['dead','talking','driving','passenger','board','glasses','photo','pilot','flight','focus','benchmark']){
    assert(!walkView({...g,[state]:true}),state)
  }
  assert(!walkView({...g,mode:'survival'}))
  assert(!walkView({...g,walkView:false}))
  assert(!walkView({...g,equip:{gun:'rifle'}}))
  assert(!walkView({...g,equip:{blade:'axe'}}))
  assert(walkView({...g,seat:{weight:1}}))
})

test('reflection age is bounded by elapsed time, accumulated motion and lightning',()=>{
  const {view,d,draw}=mirrorScene()
  d.terrainMaterials=1<<5
  assert.equal(draw(),'mirror reflected screen')
  assert.equal(draw(1/30),'reflected screen')
  assert.equal(draw(1/30),'mirror reflected screen')
  view.cam.position.x+=.06
  assert.equal(draw(),'reflected screen')
  view.cam.position.x+=.06
  assert.equal(draw(),'mirror reflected screen')
  view.uniforms.flash={value:1}
  assert.equal(draw(),'mirror reflected screen')
  view.uniforms.flash.value=.96
  assert.equal(draw(),'reflected screen','slow flash decay retains the normal cadence')
  assert.equal(draw(),'mirror reflected screen','no second reuse during a flash')
  view.uniforms.flash.value=.32
  assert.equal(draw(),'mirror reflected screen','sharp intensity change')
  view.uniforms.flash.value=0
  assert.equal(draw(),'mirror reflected screen')
  assert.equal(draw(),'reflected screen')
  view.cam.rotation.y+=.03
  assert.equal(draw(),'mirror reflected screen')
})

test('wet street reprojection at speed stays with the chase camera and one short interval',()=>{
  const {game,d,draw,view}=mirrorScene()
  d.terrainMaterials=1<<3
  game.driving='car'
  const advance=(metres,dt=1/60)=>{
    view.cam.position.z-=metres
    view.cam.updateMatrixWorld()
    return draw(dt)
  }
  const fresh='mirror reflected screen',used='reflected screen'
  assert.equal(draw(),fresh)
  assert.equal(advance(.88),used)
  assert.equal(advance(.88),fresh)
  assert.equal(advance(.44,1/120),used)
  assert.equal(advance(.44,1/120),used)
  assert.equal(advance(.44,1/120),fresh)
  assert.equal(advance(.89,1/30),fresh)
  for(const key of ['cockpit','rearView','board','gunner']){
    game[key]=true
    assert.equal(advance(.88),fresh)
    game[key]=false
    assert.equal(advance(.88),fresh)
  }
  game.driving='truck'
  assert.equal(advance(.88),fresh)
  assert.equal(advance(.88),used)
  view.origin[1]+=128
  assert.equal(advance(.88),fresh)
  view.uniforms.flash={value:1}
  assert.equal(advance(.88),fresh)
  assert.equal(advance(.88),fresh)
  view.uniforms.flash.value=0
  game.photo={}
  assert.equal(advance(.88),fresh)
  game.photo=null
  assert.equal(advance(.88),fresh)
})

test('an opening photograph never supplies the first live reflection',()=>{
  const {game,d,draw}=mirrorScene()
  d.terrainMaterials=1<<5
  game.photo={}
  assert.equal(draw(),'mirror reflected screen')
  game.photo=null
  assert.equal(draw(),'mirror reflected screen')
})
