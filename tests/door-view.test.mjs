import assert from 'node:assert/strict'
import test from 'node:test'
import {MeshBasicMaterial,Object3D,PerspectiveCamera,Vector2,Vector3,Vector4} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {View} from '../src/renderer.js'
import {EyeView} from '../src/eye-view.js'
import {infected} from '../src/horde.js'
import {cycleChoice} from '../src/interaction-choice.js'
import {HeldKeys} from '../src/input-keys.js'
import {holdoutId} from '../src/raider-sites.js'
import {raidDoors,syncWarningSign} from '../src/raider-sign.js'
import {Land} from '../src/tiles.js'
import {standardRules} from '../src/world-rules.js'
import {add,dist2,heading} from '../src/geo.js'
import {applyFrame,encodeFrame} from '../src/server-frame.js'
import {useDoor} from '../src/interaction.js'
import {unitAt} from '../src/room-power.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {bindings,KeyBindings} from '../src/key-bindings.js'
import {atViewer,liveViewer,lookViewer,lowerViewer,useViewer,viewerKey,viewerOffer} from '../src/door-view/observe.js'
import {viewerDesign} from '../src/door-view/fit.js'
import {viewerHint,viewerDisplay} from '../src/door-view/hud.js'
import {bindViewerDrag} from '../src/door-view/drag.js'
import {advance} from './fixture.mjs'

const seed='Salt-1XQQGTC',land=new Land(new World(seed))
const front={tile:land.generate(-841,-51906,0,'survival','coarse'),p:[-107671.96524977329,-6643999.787156763],yaw:-.2505320869}
const tenant={tile:land.generate(0,1,0,'survival','coarse'),p:[36.887559174926956,152.862219203641],yaw:-2.9618627558,level:1}
const wire=data=>JSON.parse(JSON.stringify(data))
function at(site=tenant,saved){
  const {p,yaw,level}=site
  const g=new Game({seed,p,yaw,centre:p,town:'Town'},
    {mode:'survival',nonce:320812,testKit:false,rules:{...standardRules,population:0},saved})
  const tile=structuredClone(site.tile)
  g.integrate(tile);g.readyAtSpawn(true)
  const base=g.space.room(p),room=level?g.space.level(base,level):base
  if(!saved){
    g.p=p.slice();g.y=room.y;g.yaw=g.camYaw=yaw;g.pitch=.043
  }
  g.updateContext()
  assert.equal(g.room,room)
  const plan=viewerOffer(g)
  assert(plan?.key,room.name)
  const app={game:g,playing:true,clearControls(){this.cleared=true}}
  return {g,tile,app,...plan}
}

test('live views from the correct side of a courtyard entrance and a lodger’s door leave the real world untouched',()=>{
  for(const site of [front,tenant]){
    const {g,app,room,f,key,lens}=at(site)
    const state=wire(g.snapshot()),focus=g.prompt.item,version=g.navVersion
    const target=g.p.slice(),yaw=g.camYaw,pitch=g.pitch
    g.horde.hear=()=>assert.fail('a silent look made a door sound')
    assert.equal(focus,f)
    assert.equal(!!f.pocket,site===tenant)
    assert.equal(f.pocket?unitAt(room,g.p).unit+'/door':room.id,f.id)
    assert(useViewer(app,key))
    assert(app.cleared)
    assert(!useViewer(app,key))
    assert.equal(liveViewer(g).f,f)
    assert(lookViewer(g,-16,11))
    const live=liveViewer(g)
    assert.deepEqual(live.lens,lens)
    assert(Math.abs(live.yaw)<.37&&live.pitch<.34)
    assert.deepEqual(wire(g.snapshot()),state)
    const resumed=at(site,validateSurvivor(state))
    assert(!atViewer(resumed.g))
    assert.deepEqual(resumed.lens,lens)
    const before=g.clock
    advance(g,.4)
    assert(g.clock>before)
    assert(liveViewer(g))
    assert(!g.space.open.has(f.id))
    assert.deepEqual(g.p,target)
    assert.equal(g.navVersion,version)
    assert.equal(g.camYaw,yaw)
    assert.equal(g.pitch,pitch)
    assert.equal(g.prompt.item,focus)
    assert(useViewer(app,'lower'))
    assert(!lowerViewer(g))
    assert(!atViewer(g))
    assert(!lookViewer(g,1,1))
  }
})

test('the reverse side, adjoining floors, non-residential fittings and stale prompts cannot borrow a lens',()=>{
  for(const site of [front,tenant]){
    const {g,f,app,key,room,lens}=at(site)
    const pos=g.p,angle=g.camYaw
    assert(!useViewer(app,key+'stale'))
    assert(!app.cleared)
    g.p=add(lens.p,f.out,.76)
    g.camYaw=angle+Math.PI
    g.updateContext()
    assert(!viewerOffer(g))
    assert(!useViewer(app,key))
    g.p=pos;g.camYaw=angle;g.updateContext()
    assert(viewerOffer(g))
    g.p=add(lens.p,f.out,-1.46)
    assert.match(viewerOffer(g).hint,/closer/)
    assert(!useViewer(app,key))
    g.p=pos;g.crouch=true
    assert.match(viewerOffer(g).hint,/Stand/)
    assert(!useViewer(app,key))
    g.crouch=false
    g.y+=3.22
    assert(!useViewer(app,key))
    g.y=room.y
    g.camYaw+=Math.PI
    assert(!viewerOffer(g))
    g.camYaw=angle
    assert(!viewerOffer(g,{action:'door',item:{...f}}))
    assert(!viewerOffer(g,{action:'search',item:f}))
    for(const type of ['clinic','office','homebase','shop'])assert(!viewerDesign({...room,type},f))
    for(const flag of ['store','military','metro','roller'])assert(!viewerDesign(room,{...f,[flag]:true}))
    if(f.pocket)for(const role of ['fitting','bedroom','privateStudy','treatment','bathroom'])
      assert(!viewerDesign(room,{...f,role}))
    else for(const entrance of ['grille','louver'])assert(!viewerDesign(room,{...f,entrance}))
    assert(!useViewer({...app,playing:false}))
    assert(useViewer(app,key))
  }
})

test('boarding, vehicle panels, inside obstructions and a displaced survivor break the sight line',()=>{
  const {g,f,app,key,lens,room,tile}=at(front)
  const attempt=()=>useViewer(app,key)
  g.space.blocked.add(f.id)
  assert(!attempt())
  g.space.blocked.delete(f.id)
  assert(attempt())
  const block={id:'block',y:f.y,h:2.4,u:f.u,w:1.2,d:.19}
  for(const distance of [.24,-.35]){
    g.space.setDynamic([{...block,p:add(lens.p,f.out,distance)}])
    assert(!liveViewer(g))
    assert(!attempt())
    assert.match(viewerOffer(g).hint,/obstructed/)
    g.space.setDynamic([])
    assert(attempt())
  }
  const other=add(lens.p,f.out,.1)
  g.peer={p:other,y:f.y}
  assert(!liveViewer(g))
  g.peer.y=f.y+3.2
  assert(attempt())
  g.enemies.push({p:other,hp:5,floorY:f.y})
  assert(!liveViewer(g))
  delete g.enemies.at(-1).floorY
  assert(!attempt())
  g.enemies.pop()
  assert(attempt())
  g.p=add(g.p,f.u,.12)
  assert(!liveViewer(g))
  g.p=front.p.slice()
  assert(attempt())
  g.room={...room}
  assert(!liveViewer(g))
  g.room=room
  tile.garrison={}
  assert(!attempt())
  delete tile.garrison
  assert(attempt())
  g.space.remove(tile.key)
  assert(!liveViewer(g))
})

test('equipment, locomotion, free camera and combat all supersede a residential viewer',()=>{
  const {g,app,key}=at()
  for(const flag of ['driving','passenger','board','flight','trainTrip','photo','glasses','pilot','helm','gunner',
    'swimming','seat','air','descent','evading','placement','interaction','attack','damage','reload','stagger','dead']){
    assert(useViewer(app,key),flag)
    const old=g[flag]
    g[flag]=true
    assert(!liveViewer(g),flag)
    assert(!useViewer(app,key),flag)
    g[flag]=old
  }
  assert(useViewer(app,key))
  g.health-=5
  assert(!liveViewer(g))
  assert(useViewer(app,key))
  advance(g,.2,{s:true})
  assert(dist2(g.p,tenant.p)>.059**2)
  assert(!liveViewer(g))
})

test('a real door opening, closing or being forced by the infected interrupts the glass immediately',()=>{
  for(const site of [front,tenant]){
    const {g,f,app,key,lens}=at(site)
    assert(useViewer(app,key))
    assert(useDoor(g,f))
    assert(!liveViewer(g))
    assert(!useViewer(app,key))
    advance(g,.8)
    if(!f.pocket)g.p=add(lens.p,f.out,-.98)
    assert(useDoor(g,f))
    assert(!useViewer(app,key))
    advance(g,.8)
    assert(useViewer(app,key))
    const threat={p:add(lens.p,f.out,.73),y:f.y,hp:50}
    for(let i=0;i<3;i++){
      g.bash(threat)
      assert(liveViewer(g))
      assert.match(viewerDisplay(atViewer(g),false),i===2?/One more hit/:/Latch damaged/)
    }
    const restored=at(site,validateSurvivor(wire(g.snapshot())))
    assert(useViewer(restored.app))
    assert.match(viewerDisplay(atViewer(restored.g),true),/One more hit/)
    g.bash(threat)
    assert(g.space.open.has(f.id))
    assert(!liveViewer(g))
  }
})

test('dedicated viewers see each change to a latch even while the door stays shut',()=>{
  for(const site of [tenant,front]){
    const host=at(site),{g,app,f}=at(site),tx={},rx={}
    g.serverReplica=true
    app.online={dedicated:true,state:'online',simReady:true}
    const sync=()=>assert(applyFrame(g,JSON.parse(encodeFrame(host.g,tx).raw),rx))
    sync()
    assert(useViewer(app))
    const prior=g.navVersion
    const threat={p:add(host.lens.p,host.f.out,.73),y:host.f.y,hp:50}
    for(let i=1;i<=3;i++){
      host.g.bash(threat)
      sync()
      const eye=liveViewer(g)
      assert.equal(eye.latchHits,i)
      assert.match(viewerDisplay(eye,false),i===3?/One more hit/:/Latch damaged/)
      assert.equal(g.navVersion,prior)
    }
    host.g.bash(threat)
    sync()
    assert.equal(g.doorDamage[f.id],4)
    assert(g.space.open.has(f.id))
    assert(!liveViewer(g))
    if(f.pocket)assert(g.doorTimers[f.id]?.length>0)
    delete host.g.doorDamage[f.id]
    sync()
    assert.equal(g.doorDamage[f.id],undefined)
  }
})

test('dedicated corrections, private co-op and reconnects cannot leave an orphaned view',()=>{
  const owner=at(),guest=at(),tx={},rx={}
  const {g,app,f}=guest
  const sync=()=>assert(applyFrame(g,JSON.parse(encodeFrame(owner.g,tx).raw),rx))
  g.serverReplica=true
  sync()
  app.online={dedicated:true,state:'online',simReady:true}
  assert(useViewer(app))
  assert(useDoor(owner.g,owner.f))
  sync()
  assert(g.space.open.has(f.id))
  assert(!liveViewer(g))
  const shared=at()
  shared.app.online={state:'online'}
  assert(useViewer(shared.app))
  shared.app.online.state='closed'
  assert(!liveViewer(shared.g))
  assert(!useViewer(shared.app))
  shared.app.online.state='online'
  assert(!liveViewer(shared.g))
  assert(useViewer(shared.app))
  shared.app.online={state:'online'}
  assert(!liveViewer(shared.g))
  assert(useViewer(shared.app))
  shared.app.playing=false
  assert(!liveViewer(shared.g))
  shared.app.playing=true
  assert(useViewer(shared.app))
  shared.g.space.open.add(shared.f.id)
  assert(!liveViewer(shared.g))
})

test('rebound keys, safe attack cancellation and an accessible translated touch target',t=>{
  const {g,app,key}=at()
  const language=globalThis.GAME_FILES,old=bindings.save()
  t.after(()=>{
    bindings.load(old)
    if(language)globalThis.GAME_FILES=language
    else delete globalThis.GAME_FILES
  })
  globalThis.GAME_FILES={language:{messages:{'viewer.raise':'عين الباب','viewer.lower':'下げる'}}}
  assert(bindings.assign('peephole',0,'Numpad7').ok)
  const command=bindings.resolve('foot',{code:'Numpad7'})
  const html=viewerHint(g,g.prompt,true)
  assert(html.includes('data-do="doorView:'+key+'"'))
  assert.match(html,/Num 7/)
  assert.match(html,/عين الباب/)
  assert(viewerKey(app,command))
  assert(viewerKey(app,{id:'sprint'}))
  assert(!viewerKey(app,{id:'lookLeft'}))
  assert.match(viewerDisplay(atViewer(g),true),/下げる/)
  for(const id of ['use','attack','call','back']){
    assert(viewerKey(app,{id}))
    assert(!atViewer(g))
    assert(viewerKey(app,command))
  }
  assert(!viewerKey(app,{id:'quickPack'}))
  assert(!atViewer(g))
  assert(viewerKey(app,command))
  assert(!viewerKey(app,{id:'forward'}))
  assert(!atViewer(g))
})

test('previous valid layouts keep their custom actions when new defaults collide',()=>{
  const overrides={forward:['Shift+KeyL'],gas:['Shift+KeyX'],backward:['KeyS','Numpad6']}
  const k=new KeyBindings({layout:'fr',overrides})
  assert(!k.recovered)
  assert.equal(k.resolve('foot',{code:'KeyL',shiftKey:true}).id,'forward')
  assert.equal(k.resolve('car',{code:'KeyX',shiftKey:true}).id,'gas')
  assert(k.label('peephole')&&k.label('pace'))
  assert.notEqual(k.label('peephole'),'Shift + L')
  assert.notEqual(k.label('pace'),'Shift + X')
  const again=new KeyBindings(k.save())
  assert.deepEqual(again.save(),k.save())
  const damaged=new KeyBindings({overrides:{...overrides,forward:['KeyQ']}})
  assert(damaged.recovered)
  const sprint=new KeyBindings({overrides:{forward:['KeyL'],inspect:['Numpad4'],gas:['KeyX'],gearbox:['Numpad2']}})
  assert(!sprint.recovered)
  for(const shiftKey of [true,false]){
    assert.equal(sprint.resolve('armed',{code:'KeyL',shiftKey}).id,'forward')
    assert.equal(sprint.resolve('car',{code:'KeyX',shiftKey}).id,'gas')
  }
  assert.deepEqual(new KeyBindings(sprint.save()).save(),sprint.save())
})

test('real shoulder view keeps a nearby switch available until the player selects the door',()=>{
  const {g,tile,app,key,f}=at(tenant)
  const view=renderView(tile)
  g.walkView=false
  for(let i=0;i<50;i++){
    view.camera(g,1/60)
    advance(g,1/60)
  }
  const chosen=g.prompt
  assert(chosen.item.id.endsWith('/lighting'))
  assert(!useViewer(app,key))
  assert.equal(g.prompt,chosen)
  const choices=g.interactionChoices.length
  for(let i=0;i<choices&&g.prompt?.item!==f;i++)assert(cycleChoice(g))
  assert.equal(g.prompt.item,f)
  assert(useViewer(app,key))
  advance(g,.25)
  assert(liveViewer(g))
  assert.equal(g.prompt.item,f)
  assert.equal(g.walkView,false)
})

function renderView(tile){
  const unit=value=>({value})
  return Object.assign(Object.create(View.prototype),{
    player:{root:new Object3D()},eyeBlend:0,eyeView:new EyeView(),origin:tile.origin,openLeaves:[],pressure:0,camDistance:3.38,
    settings:{fov:57,motion:false,quality:1},cam:new PerspectiveCamera(57,16/9,.065,8200),
    props:new Map(),gear:{root:new Object3D()},particles:{},
    uniforms:{lampOrigin:unit(new Vector3()),lampAxis:unit(new Vector3()),beams:unit(new Vector4()),
      rearLamps:unit(new Vector4()),beamDirection:unit(new Vector3()),rain:unit(0),snow:unit(0),lightOn:unit(0)},
    screen:{focus:unit(0),portraitLens:unit(new Vector2())},
    lastQ:1,quality:1,count:0,gl:{info:{reset(){}}},stairShade:{sync(){}},sync:g=>g.room
  })
}

test('a generated courtyard mesh retains its actual attachment and opening when streamed to a low-end camera',()=>{
  const {g,tile,room,f,app,key}=at(front)
  const view=renderView(tile),door={f},group=new Object3D()
  view.lastQ=view.settings.quality=view.quality=0
  view.mat=new MeshBasicMaterial()
  view.entranceGeo=Object.create(null)
  Object.assign(view.uniforms,{drawLimit:{value:146},day:{value:1},detailFade:{value:0},powder:{value:0}})
  const d={origin:tile.origin,rooms:[room],lights:[]}
  view.tiles=new Map([[room.owner,{d,group,doors:[door],floor:{material:{}}}]])
  view.sync=g=>{view.syncTiles(g,[]);return g.room}
  view.drawScene=()=>{
    assert(view.lensPower<0)
    assert(door.viewerTrim&&door.viewerBody!==door.viewerTrim)
    assert.equal(door.viewerTrim,door.mesh.geometry)
    assert.equal(door.mesh.parent,group)
    assert.equal(door.open,0)
  }
  assert(useViewer(app,key))
  view.draw(g,1/60)
  assert(lowerViewer(g))
  const mesh=door.mesh,trim=door.viewerTrim
  view.syncTiles({...g,p:add(f.p,f.out,25)},[])
  assert.equal(mesh.geometry,door.viewerBody)
  view.syncTiles({...g,p:add(f.p,f.out,45)},[])
  assert(!mesh.parent)
  view.syncTiles(g,[])
  assert.equal(mesh.parent,group)
  assert.equal(trim,mesh.geometry)
  assert(useDoor(g,f))
  advance(g,.4)
  view.syncTiles(g,[])
  assert(door.open>.5)
  assert.equal(mesh.geometry,trim)
  for(const model of Object.values(view.entranceGeo))model.dispose()
  view.mat.dispose()
})

test('an interrupted render restores aim, exposure, actor and hidden leaves for either camera and both door types',()=>{
  for(const site of [front,tenant]){
    const {g,tile,room,app,key,f,lens}=at(site)
    g.walkView=!!f.pocket
    g.torch=true
    const v=renderView(tile),actor=v.cam
    const mesh={visible:true,parent:{},geometry:{}},door={f,mesh,open:0,viewerTrim:mesh.geometry}
    v.tiles=new Map([[room.owner,{group:{visible:true},doors:f.pocket?[]:[door]}]])
    v.interiors=new Map([[room,{mesh,motion:[door]}]])
    const other={f:{...f,id:'other',p:add(lens.p,[1,0],6.71),a:add(lens.p,[1,0],6),w:1.42},
      mesh:{visible:false,rotation:{y:0}}}
    v.openLeaves.push(other)
    const before=actor.projectionMatrix.clone()
    const camera=v.camera
    let aim,body,torch
    v.camera=(g,dt)=>{
      camera.call(v,g,dt)
      before.copy(actor.projectionMatrix)
      aim=g.aim
      body=v.player.root.visible
      torch=v.uniforms.lightOn.value
      assert.equal(v.cam,actor)
    }
    const frame=()=>v.draw(g,1/60)
    assert(useViewer(app,key))
    assert(lookViewer(g,-99,99))
    v.drawScene=()=>{
      assert(v.lensPower<0)
      assert.notEqual(v.cam,actor)
      assert.equal(v.cam.aspect,actor.aspect)
      assert.deepEqual(v.cam.position,v.pos(lens.eye,lens.y))
      assert(Math.abs(v.cam.rotation.y+heading(f.out)-.364)<1e-6)
      assert.equal(v.cam.rotation.x,-.336)
      assert.equal(v.uniforms.lightOn.value,0)
      assert.equal(other.mesh.visible,true)
      assert.equal(g.aim,aim)
      assert.deepEqual(actor.projectionMatrix,before)
      throw new Error('aborted render')
    }
    assert.throws(frame,/aborted render/)
    assert.equal(v.cam,actor)
    assert.equal(v.lensPower,0)
    assert.equal(v.player.root.visible,body)
    assert.equal(v.uniforms.lightOn.value,torch)
    assert(!other.mesh.visible)
    assert.equal(g.aim,aim)
    other.f.a=add(lens.eye,[1,0],-.6)
    other.f.y=f.y-3.16
    v.drawScene=()=>assert(v.lensPower<0,'the flat below cannot block a higher opening')
    frame()
    other.f.y=f.y
    v.drawScene=()=>{
      assert.equal(v.cam,actor)
      assert(!v.lensPower)
      assert(!atViewer(g))
    }
    frame()
    v.openLeaves.length=0
    assert(useViewer(app,key))
    mesh.visible=false
    frame()
    mesh.visible=true
    assert(useViewer(app,key))
    door.open=.0001
    frame()
    door.open=0
    assert(useViewer(app,key))
    if(!f.pocket){
      door.sign={visible:true}
      frame()
      door.sign.visible=false
      assert(useViewer(app,key))
    }
    v.tiles.clear()
    frame()
  }
})

test('a quiet, stationary survivor can watch real infected without giving them a sight or sound through the leaf',()=>{
  const {g,app,f,lens}=at(front)
  const p=add(lens.p,f.out,1.79)
  assert(!g.space.solid(p,g.space.ground(p),.34,1.84))
  const z=infected('visitor',p,g.seedInt)
  z.yaw=heading(f.out)+Math.PI;z.wander=7.94
  g.enemies.push(z)
  assert(useViewer(app))
  for(let i=0;i<4;i++){
    advance(g,.7)
    assert(liveViewer(g))
    assert(!z.see&&!z.alert&&!z.attack)
    assert(!g.space.open.has(f.id))
    assert.equal(g.health,100)
  }
  z.p=add(lens.eye,f.out,.09)
  assert(!liveViewer(g))
})

test('a pursuing infected forces the real studio door, warns the player and cancels held pan keys before entry',()=>{
  const {g,f,app,key,lens}=at(tenant)
  app.keys=new HeldKeys()
  const z=infected('viewer-lab/0',add(lens.p,f.out,1.79),g.seedInt,true)
  z.floorY=f.y;z.yaw=heading(f.out)+Math.PI
  g.enemies.push(z)
  assert(useViewer(app,key))
  assert(app.keys.press('Numpad7','ArrowLeft'))
  const hits=new Set()
  for(let i=0;i<125;i++){
    advance(g,.06)
    const view=liveViewer(g)
    if(!view)break
    if(view.latchHits){
      hits.add(view.latchHits)
      if(view.latchHits===3)assert.match(viewerDisplay(view,false),/One more hit/)
    }
    assert(app.keys.has('ArrowLeft'))
  }
  assert.deepEqual([...hits],[1,2,3])
  assert.equal(g.doorDamage[f.id],4)
  assert(g.space.open.has(f.id))
  assert(!app.keys.has('ArrowLeft'))
  assert(!atViewer(g))
  assert(!useViewer(app,key))
})

test('an obstruction conveys only real latch damage, without exposing an actor or a neighbouring door',()=>{
  const {g,lens,f}=at(front)
  g.peer={p:lens.eye,y:f.y,name:'Hidden witness'}
  g.doorDamage[f.id+'-next']=3
  assert.match(viewerHint(g,g.prompt,true),/obstructed/)
  assert.equal(viewerHint(g,g.prompt,false),'')
  g.doorDamage[f.id]=3
  const html=viewerHint(g,g.prompt,false)
  assert.match(html,/One more hit/)
  assert.doesNotMatch(html,/Hidden witness|data-do=/)
})

test('a live holdout board masks the barrel until the actual sign comes down',()=>{
  const {g,app,f,key}=at(front)
  const door={f,mesh:new Object3D(),inward:1},held=new Set()
  const sign=()=>syncWarningSign(door,raidDoors(g,held),g.seedInt,()=>new Object3D())
  const guard={group:holdoutId(f.id,g.seedInt),role:'driver',hp:50,p:add(f.p,f.u,4),y:f.y}
  g.raids.actors.clear()
  g.raids.actors.set('guard',guard)
  sign()
  assert(!door.sign)
  assert(useViewer(app,key))
  guard.role='lookout'
  sign()
  assert(door.sign.visible)
  assert(!liveViewer(g))
  assert(!useViewer(app,key))
  guard.hp=0
  sign()
  assert(!door.sign.visible)
  assert(useViewer(app,key))
})

test('drag and touch look consume only the current raised eye, without pointer lock or delayed fire in play',()=>{
  const {g,app,key}=at()
  const taps=[],canvas=Object.assign(new EventTarget(),{clientWidth:320,clientHeight:656,setPointerCapture:id=>taps.push(id)})
  app.settings={sensitivity:1}
  let captured=false
  app.pointer={canLook:()=>captured}
  bindViewerDrag(canvas,app)
  const send=(type,x,other={})=>canvas.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{
    pointerId:5,pointerType:'touch',clientX:x,clientY:263,isPrimary:true,button:0,...other
  }))
  assert(send('pointerdown',92))
  const yaw=g.camYaw
  assert(useViewer(app,key))
  assert(!send('pointerdown',92))
  send('pointermove',247,{pointerId:12})
  assert.equal(atViewer(g).yaw,0)
  send('pointermove',247)
  send('pointerup',247)
  assert.equal(atViewer(g).yaw,.364)
  assert(!send('pointerdown',150,{pointerType:'mouse'}))
  send('pointermove',30,{pointerType:'mouse'})
  assert(atViewer(g).yaw<.25)
  send('pointercancel',30)
  send('pointerup',30)
  assert(atViewer(g))
  assert(!send('pointerdown',84))
  lowerViewer(g)
  assert(useViewer(app,key))
  send('pointermove',276)
  send('pointerup',276)
  assert.equal(atViewer(g).yaw,0)
  assert.deepEqual(taps,[5,5,5])
  captured=true
  assert(send('pointerdown',83,{pointerType:'mouse'}))
  assert(atViewer(g))
  assert(!send('pointerdown',84))
  send('pointerup',84)
  assert(!atViewer(g))
  assert.equal(g.camYaw,yaw)
})
