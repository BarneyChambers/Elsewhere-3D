import {holdoutId} from '../src/raider-sites.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,LessDepth,LessEqualDepth,MeshBasicMaterial,Scene,Skeleton,SkinnedMesh,Vector3} from 'three'
import {FittingRoom} from '../src/wardrobe/live.js'
import {View} from '../src/renderer.js'
import {humanSample} from '../src/human/arrival.js'
import {GraphicsRecovery} from '../src/graphics-recovery.js'
import {StairShade} from '../src/stair-shade.js'
import {BoatView} from '../src/boats/view.js'
import {boatPlan} from '../src/boats/plan.js'
import {buildBoat} from '../src/boats/build.js'
import {Traces} from '../src/traces.js'
import {RoadEffects} from '../src/road-effects.js'
import {SIZE} from '../src/geo.js'
import {doorSwing} from '../src/interaction.js'
import {shutterHeight} from '../src/garage-space.js'
import {Batch} from '../src/mesh.js'
import {flat} from './fixture.mjs'

test('the first flight frame masks coarse ground in loaded sectors, including on low quality',()=>{
  const chart={value:{}},uniforms={flight:{},detailFade:{}}
  const view=Object.assign(Object.create(View.prototype),{
    origin:[-128,384],panoramaOrigin:[-256,256],quality:0,uniforms,
    skyline:{position:new Vector3()},skylineMaterial:{uniforms:{chart}},backdrop:{value:0}
  })
  view.syncSkyline(true,.035)
  assert.equal(uniforms.detailFade.value,1)
  assert.equal(uniforms.flight.value,2)
  assert.equal(view.skyline.visible,true)
  assert.deepEqual(view.skyline.position.toArray(),[-128,0,-128])
  view.syncSkyline(false,.035)
  assert.equal(uniforms.detailFade.value,0)
  assert.equal(view.skyline.visible,false)
  view.quality=2
  view.backdrop.value=0
  view.syncSkyline(false,.035)
  assert.equal(uniforms.detailFade.value,.035*1.23)
  chart.value=null
  view.syncSkyline(true,.035)
  assert.equal(uniforms.flight.value,1)
  assert.equal(uniforms.detailFade.value,0)
})

test('doors keep their poses between passes and across a change of sector',()=>{
  const scene=new Scene(),mat=new MeshBasicMaterial(),model=new BoxGeometry()
  scene.matrixAutoUpdate=scene.matrixWorldAutoUpdate=false
  const view=Object.assign(Object.create(View.prototype),{
    scene,mat,doorGeo:[model,model,model],shutters:[],tiles:new Map(),openLeaves:[],
    quality:0,origin:[0,0],uniforms:{drawLimit:{value:146},detailFade:{value:0},powder:{value:0}}
  })
  const door={id:'a',p:[SIZE,1],a:[SIZE,0],u:[0,1],out:[-1,0],y:5,w:1.42}
  const roller={...door,id:'b',a:[SIZE+2,0],roller:true,finish:1,w:3.8}
  const d={...flat(1),labels:[],lights:[],doors:[door,roller],mask:new Uint8Array(4),
    base:new Batch().bake(),near:new Batch().bake(),glass:new Batch().bake()}
  const g={p:[SIZE,0],time:0,space:{open:new Set()},doorTimers:{}}
  view.addTile(d)
  const {doors:[leaf,bay],floor}=view.tiles.get(d.key)
  const update=()=>{view.syncTiles(g,[]);scene.updateMatrixWorld()}
  const point=mesh=>new Vector3().setFromMatrixPosition(mesh.matrixWorld).toArray()
  update()
  assert.deepEqual(point(leaf.mesh),[SIZE,5,0])
  for(const [room,cover,late] of [[{},0,true],[null,1,true],[null,0,false]]){
    g.room=room;view.uniforms.burial={value:cover}
    update()
    assert.equal(floor.renderOrder,late?1:-2)
    assert.equal(floor.material.depthFunc,late?LessDepth:LessEqualDepth)
  }
  assert.equal(leaf.sign,undefined)
  g.seedInt=321;g.mode='survival'
  const guard={hp:90,role:'sentry',group:holdoutId(door.id,g.seedInt)}
  g.raids={actors:new Map([['guard',guard]])}
  update()
  assert.equal(leaf.sign.parent,leaf.mesh)
  assert.equal(leaf.sign.visible,true)
  assert.equal(bay.sign,undefined)
  const sign=leaf.sign.matrixWorld.clone()
  const closed=leaf.mesh.matrixWorld.clone()
  for(const id of ['a','b']){
    g.space.open.add(id)
    g.doorTimers[id]={from:0,to:1,length:1,until:1}
  }
  g.time=.5
  update()
  assert.equal(leaf.mesh.rotation.y,-Math.PI/2+doorSwing/2)
  assert(!leaf.mesh.matrixWorld.equals(closed))
  assert(!leaf.sign.matrixWorld.equals(sign))
  guard.hp=0
  assert.deepEqual(point(bay.mesh),[SIZE+2,5+shutterHeight/2,0])
  assert.equal(bay.mesh.matrixWorld.elements[5],.5)
  assert.deepEqual(view.openLeaves,[leaf])
  g.time=1
  view.origin=[SIZE,0]
  update()
  assert.deepEqual(point(floor),[0,0,0])
  assert.deepEqual(point(leaf.mesh),[0,5,0])
  assert.equal(leaf.sign.visible,false)
  view.signGeometry.dispose()
  assert.deepEqual(point(bay.mesh),[2,5+shutterHeight,0])
  let writes=0
  for(const mesh of [leaf.mesh,bay.mesh,floor])mesh.updateMatrix=()=>writes++
  update()
  assert.equal(writes,0)
  view.removeTile(d.key)
})


test('only nearby doors enter the scene graph, even with a quality switch or a long jump',()=>{
  const scene=new Scene(),mat=new MeshBasicMaterial(),model=new BoxGeometry()
  const view=Object.assign(Object.create(View.prototype),{
    scene,mat,doorGeo:Array(5).fill(model),shutters:[],tiles:new Map(),openLeaves:[],
    quality:0,origin:[0,0],uniforms:{drawLimit:{value:258},detailFade:{value:0},powder:{value:1}}
  })
  const doors=[0,33.9,34,59,66,97,108,111,117,185,40].map((x,i)=>({
    id:String(i),p:[x,5],a:[x,5],u:[0,1],out:[-1,0],y:0,w:1.42,roller:i===7,finish:0
  }))
  const d={...flat(),labels:[],lights:[],doors,mask:new Uint8Array(4),
    base:new Batch().bake(),near:new Batch().bake(),glass:new Batch().bake()}
  const g={p:[0,5],time:0,space:{open:new Set()},doorTimers:{}}
  view.addTile(d)
  const t=view.tiles.get(d.key)
  const steps=[[0,0],[0,2],[0,0,2],[0,0,1],[0,0,0],[7,2],[7.1,2],[9,0],[10,1],[110,2],[155,2],[181,2],[0,2]]
  for(const [x,q,preset] of steps){
    g.p[0]=x;view.quality=q
    view.settings=preset===undefined?undefined:{quality:preset}
    view.syncTiles(g,[]);scene.updateMatrixWorld()
    for(const {mesh,f} of t.doors){
      const active=Math.abs(f.p[0]-x)<(f.roller?102:(preset??q)?59:34)
      assert.equal(mesh?.parent===t.group,active,'door '+f.id+' at '+x)
      if(active){
        assert(mesh.visible)
        assert.equal(mesh.matrixWorld.elements[12],f.p[0])
        mesh.visible=false // a close door can hide just for the current camera
      }
    }
  }
  view.removeTile(d.key)
})


test('weapon and infected shaders are linked before play without parallel shader support',async()=>{
  const scene=new Scene(),seen=[],previous={},frame={}
  const finish=new MeshBasicMaterial()
  const gl={
    extensions:{has:()=>false},getRenderTarget:()=>previous,
    setRenderTarget(t){this.target=t},
    render(root){
      assert.equal(this.target,frame)
      root.traverse(m=>{
        if(m.material===finish){seen.push(finish);return}
        if(!m.material?.defines?.INFECTED)return
        assert(m.isInstancedMesh&&m.instanceColor&&!m.frustumCulled)
        assert.equal(m.geometry.getAttribute('position'),undefined)
        seen.push(m.material)
      })
    }
  }
  const bands=[false,true,true].map(far=>{
    const material=new MeshBasicMaterial()
    material.defines={INFECTED:1,...(far?{DISTANT:1}:{})}
    return {material}
  })
  const view=Object.assign(Object.create(View.prototype),{
    gl,scene,frame,crowd:{bands},props:{material:finish},doorGeo:[new BoxGeometry()],
    cockpit:{prepare:()=>new MeshBasicMaterial()},skylineMaterial:new MeshBasicMaterial()
  })
  await view.preparePrograms()
  await view.preparePrograms()
  assert.deepEqual(seen,[finish,bands[0].material,bands[1].material])
  assert.equal(gl.target,previous)
  assert.equal(scene.children.length,0)
})

test('an empty roadside spawn prepares the first batched car, glazing and both vehicle shadows',async()=>{
  for(const parallel of [false,true]){
    const {view,previous}=firstFrame(parallel)
    const body=new MeshBasicMaterial(),glass=new MeshBasicMaterial(),depth=new MeshBasicMaterial()
    view.fleet={bands:[{solid:{mesh:{material:body}},glass:{mesh:{material:glass}}}]}
    view.depthMat=depth
    const calls=[],disposed=new Set()
    for(const pass of ['compile','render']){
      const draw=view.gl[pass]
      view.gl[pass]=function(root,...args){
        const lit=root.children.some(m=>m.isHemisphereLight)
        root.traverse(m=>{
          if(![depth,glass,body].includes(m.material))return
          const kind=m.material===depth?'shadow':m.material===glass?'glass':'body'
          assert.equal(lit,kind!=='shadow',kind)
          assert.equal(m.frustumCulled,false)
          assert.equal(m.geometry.getAttribute('position'),undefined)
          assert.ok(m.isBatchedMesh||m.isInstancedMesh&&m.instanceColor)
          if(m.isBatchedMesh)assert.equal(m.instanceCount,0)
          calls.push([pass,kind,m.isBatchedMesh?'batch':'colour'].join(' '))
          if(pass==='render'){
            if(m.isBatchedMesh)m.geometry.addEventListener('dispose',()=>disposed.add(m))
            else m.addEventListener('dispose',()=>disposed.add(m))
          }
        })
        draw.call(this,root,...args)
      }
    }
    await view.preparePrograms(()=>true,'explore')
    await view.preparePrograms(()=>true,'explore')
    const variants=['body batch','glass batch','shadow batch','shadow colour']
    assert.deepEqual(calls.sort(),(parallel?['compile','render']:['render']).flatMap(p=>variants.map(v=>p+' '+v)).sort())
    assert.equal(disposed.size,4)
    assert.equal(view.gl.target,previous)
    assert.equal(view.scene.children.length,0)
  }
})

function firstFrame(parallel){
  const frame={},previous={},compiled=[],rendered=[],disposed=[]
  const gl={
    extensions:{has:()=>parallel},getRenderTarget(){return this.target??previous},
    info:{programs:[{isReady:()=>true}]},
    setRenderTarget(t){this.target=t},
    compile(root){
      root.traverse(m=>{if(m.material?.defines?.TAILORED)compiled.push(m.material)})
    },
    render(root){
      assert.equal(this.target,frame)
      root.traverse(m=>{
        if(!m.material?.defines?.TAILORED)return
        assert.equal(m.frustumCulled,false)
        assert.equal(m.geometry.getAttribute('position'),undefined)
        if(m.isInstancedMesh){
          assert.equal(m.instanceColor,null,'colour would select another WebGL program')
          m.addEventListener('dispose',()=>disposed.push(m.material))
        }else{
          assert.equal(m.skeleton,view.player.mesh.skeleton)
          // WebGLRenderer sorts even meshes exempt from frustum culling.
          if(m.boundingSphere===null)m.computeBoundingSphere()
        }
        rendered.push(m.material)
      })
    }
  }
  const view=Object.assign(Object.create(View.prototype),{
    gl,scene:new Scene(),frame,doorGeo:[new BoxGeometry()],uniforms:{},
    props:{material:new MeshBasicMaterial()},skylineMaterial:new MeshBasicMaterial(),
    cockpit:{prepare:()=>new MeshBasicMaterial()}
  })
  const mesh=new SkinnedMesh()
  mesh.bind(new Skeleton())
  view.player={view,mesh,face:{state:{}}}
  for(const name of ['citizens','crowd']){
    const bands=[0,1,2].map(i=>({material:view.material({poses:{value:[name,i]}})}))
    view[name]={bands,fittings:new FittingRoom(view,[{}],name==='crowd',null)}
  }
  return {view,compiled,rendered,disposed,previous}
}

test('early terrain and delayed outfit samples use the world lights while the depth pass stays unlit',async()=>{
  const {view}=firstFrame(true)
  view.effect=new Scene()
  view.depthMat=new MeshBasicMaterial()
  const seen=new Set()
  const {compile,render}=view.gl
  function check(root,scene){
    const lit=scene===view.scene||root.children.some(m=>m.isHemisphereLight)
    root.traverse(m=>{
      if(m.material===view.depthMat){assert.equal(lit,false);seen.add('depth')}
      if(m.material?.defines?.TERRAIN){assert.ok(lit);seen.add('terrain')}
      if(m.material?.defines?.TAILORED){assert.ok(lit);seen.add('outfit')}
    })
  }
  view.gl.compile=function(root,cam,target){check(root,target);compile.call(this,root)}
  view.gl.render=function(root){check(root);render.call(this,root)}
  view.prepareSurfaces()
  await view.preparePrograms(()=>true,'survival')
  assert.deepEqual(seen,new Set(['terrain','depth','outfit']))
})

for(const parallel of [true,false])test('the first outfit transfer cannot trigger cold shader links, parallel='+parallel,async()=>{
  const {view,compiled,rendered,disposed,previous}=firstFrame(parallel)
  await view.preparePrograms(()=>true,'survival')
  await view.preparePrograms(()=>true,'survival')
  assert.equal(rendered.length,7,'player plus three clothing distances per population')
  assert.equal(disposed.length,6)
  if(parallel)assert.deepEqual(compiled,rendered)
  assert.equal(view.gl.target,previous)
  assert.equal(view.scene.children.length,0)
  assert(rendered.includes(view.player.outfitMaterial))
  for(const people of [view.citizens,view.crowd]){
    for(let lod=0;lod<3;lod++){
      const m=people.fittings.material(0,lod,people.bands[lod])
      assert(rendered.includes(m),'the actual fitting reuses the material')
      assert.equal(m.uniforms.poses,people.bands[lod].material.uniforms.poses)
      assert.equal(!!m.defines.STATIC_PORTRAIT,lod>0)
      assert.equal(!!m.defines.DISTANT_OUTFIT,lod===2)
      assert.equal(!!m.defines.TAILORED_HORDE,people===view.crowd)
    }
    assert.equal(people.fittings.pending.size,0)
    assert.equal(people.fittings.cache.size,0)
  }
})

for(const parallel of [true,false])test('prepare both character distances before the first transfer, parallel='+parallel,async t=>{
  const {view,previous}=firstFrame(parallel)
  view.effect=new Scene()
  view.uniforms.inPack={value:0}
  const group=view.humanSample=humanSample(view.uniforms)
  const meshes=group.children.filter(m=>m.isMesh),first=meshes[0]
  t.after(()=>{
    for(const mesh of meshes)mesh.material.dispose()
    first.geometry.dispose()
    first.skeleton.dispose()
    first.material.map.dispose()
  })
  assert.equal(group.parent,null)
  assert.equal(group.children.filter(m=>m.isHemisphereLight).length,1)
  assert.equal(group.children.filter(m=>m.isDirectionalLight).length,1)
  // A different light count changes the Three.js program key. In
  // particular, a cold reflection must reuse the prepared actor shaders.
  for(const layer of [0,2,3]){
    const types=group.children.filter(m=>m.isLight&&m.layers.isEnabled(layer)).map(m=>m.type)
    assert.deepEqual(types,['HemisphereLight','DirectionalLight'],'actor lights on camera layer '+layer)
  }
  assert.deepEqual(meshes.map(m=>m.material.customProgramCacheKey()),[
    'hm-skin-3','hm-skin-3-mid','outfit-v2-cloth','outfit-v2-eyes','outfit-v2-mouth','outfit-v2-hair','equipment-v1'
  ].map(key=>key+'-world-v1'))
  for(const mesh of meshes){
    assert(mesh.isSkinnedMesh&&!mesh.frustumCulled&&mesh.boundingSphere)
    assert.equal(mesh.geometry.getAttribute('position'),undefined)
    assert.equal(mesh.skeleton,first.skeleton)
    assert.equal(mesh.skeleton.bones.length,0)
    assert.notEqual(mesh.skeleton,view.player.mesh.skeleton)
    const {material}=mesh
    assert.equal(!!material.map,material.name!=='Fitted equipment')
    assert.equal(material.vertexColors,material.name!=='HM08 skin')
    assert.equal(material.alphaTest>0,material.name==='HM08 hair')
  }
  const events=[]
  for(const op of ['compile','render']){
    const original=view.gl[op]
    view.gl[op]=function(root){
      if(root===group){
        assert.equal(this.target,view.frame)
        events.push(op)
      }
      original.call(this,root)
    }
  }
  const expected=parallel?['compile','render']:['render']
  view.prepareSurfaces()
  assert.deepEqual(events,expected.slice(0,-1))
  await view.preparePrograms(()=>false,'explore')
  assert.deepEqual(events,expected.slice(0,-1))
  await view.preparePrograms(()=>true,'explore')
  await view.preparePrograms(()=>true,'explore')
  assert.deepEqual(events,expected)
  assert.equal(view.gl.target,previous)
  assert.equal(view.scene.children.length,0)
  first.skeleton.computeBoneTexture()
  const seen=new Set()
  const resources=[first.material.map,first.material.userData.hmGrain.value,first.skeleton.boneTexture,first.geometry]
  for(const resource of resources)resource.addEventListener('dispose',event=>{
    if(event.contextLost)seen.add(resource)
  })
  const state=new GraphicsRecovery(()=>Promise.resolve())
  state.suspend(view)
  assert.deepEqual(seen,new Set(resources))
  await state.restore(current=>state.warm(view,'explore',current))
  assert.deepEqual(events,[...expected,...expected])
  assert.equal(view.gl.target,previous)
  assert.equal(group.parent,null)
})

test('a peaceful start skips infected fittings and a later survival game prepares them',async()=>{
  const {view,rendered}=firstFrame(false)
  await view.preparePrograms(()=>true,'explore')
  assert.equal(rendered.length,4)
  assert(!rendered.some(m=>m.defines.TAILORED_HORDE))
  await view.preparePrograms(()=>true,'survival')
  assert.equal(rendered.filter(m=>m.defines.TAILORED_HORDE).length,3)
})

test('a cancelled shader warmup cannot render or consume the next arrival',async()=>{
  const {view,rendered,previous}=firstFrame(true)
  await view.preparePrograms(()=>false,'survival')
  assert.equal(rendered.length,0)
  assert.equal(view.gl.target,previous)
  assert(!view.programsReady)
  await view.preparePrograms(()=>true,'horde')
  assert.equal(rendered.length,4)
  assert.equal(rendered.filter(m=>m.defines.TAILORED_HORDE).length,3)
  assert.equal(view.gl.target,previous)
})

test('context recovery reheats current outfits and cleans up if draw submission fails',async()=>{
  const {view,disposed,previous,compiled}=firstFrame(true)
  view.effect=new Scene()
  await view.preparePrograms(()=>true,'explore')
  const render=view.gl.render
  view.gl.render=root=>{render.call(view.gl,root);throw Error('lost again')}
  await assert.rejects(view.restorePrograms(()=>true,'explore'),/lost again/)
  assert.equal(disposed.length,6)
  assert.equal(view.gl.target,previous)
  assert(!view.programsReady)
  view.gl.render=render
  await view.restorePrograms(()=>true,'explore')
  assert.equal(compiled.length,12)
  assert.equal(disposed.length,9)
  assert(view.programsReady)
})

for(const phase of ['menu','loading','playing'])test('context loss prepares shaders once on return ('+phase+')',async()=>{
  const {view,compiled,rendered}=firstFrame(true)
  view.effect=new Scene()
  const state=new GraphicsRecovery(()=>Promise.resolve())
  await view.preparePrograms(()=>true,'survival')
  assert(view.programsReady)
  state.suspend(view)
  assert.equal(view.programsReady,false)
  await state.restore(current=>{
    if(phase==='playing')return state.warm(view,'survival',current)
  })
  assert.equal(compiled.length,phase==='playing'?14:7)
  if(phase==='menu')await state.warm(view,'survival')
  const draw=()=>{
    assert(view.programsReady)
    assert.equal(compiled.length,14)
    assert.equal(rendered.length,14)
  }
  await state.present(draw,null,view,'survival')
  await state.present(draw,null,view,'survival')
})

test('an interrupted compile or cancelled recovery leaves the next arrival unprepared',async()=>{
  const {view,rendered}=firstFrame(true)
  view.effect=new Scene()
  const state=new GraphicsRecovery(()=>Promise.resolve())
  const first=state.warm(view,'explore')
  state.suspend(view)
  await first
  await state.restore(()=>{})
  const abort=new AbortController()
  const stale=state.present(assert.fail,abort.signal,view,'explore')
  abort.abort()
  await assert.rejects(stale,{name:'AbortError'})
  assert.equal(rendered.length,0)
  assert(!view.programsReady)
  let draws=0
  await state.present(()=>{
    assert.equal(rendered.length,4*(++draws))
    if(draws===1){
      state.suspend(view)
      void state.restore(()=>{})
    }
  },null,view,'explore')
  assert.equal(draws,2)
})

test('returning to the menu releases the last world and draw lists while keeping reusable effects',()=>{
  const game={time:1,p:[0,0],vehicles:{},degrees:18,speed:0,yaw:0,swimming:true}
  let drops=0
  const view=Object.assign(Object.create(View.prototype),{
    origin:[0,0],scene:new Scene(),quality:2,backdrop:{},sources:[],openLeaves:[{}],resize(){},
    uniforms:{snow:{value:1},windVelocity:{value:{}},wakes:{value:[{set(){}},{}]}},
    tiles:new Map(),interiors:new Map(),people:new Map(),objects:new Map(),trains:new Map(),
    aircraft:new Map(),boatView:new BoatView(),peerView:{reset(){}},stairShade:new StairShade(),gl:{renderLists:{dispose(){drops++}}}
  })
  const traces=view.traces=new Traces(view),road=view.roadEffects=new RoadEffects(view)
  traces.draw(view,game)
  road.draw(view,game)
  assert.equal(traces.last,game)
  assert.equal(road.scene,game)
  assert.equal(traces.ripples.length,1)
  const nodes=view.scene.children.slice()
  const plan=boatPlan({key:'skiff',stamp:463,scheme:1}),root=buildBoat(plan)
  let meshes=0,released=0
  root.traverse(part=>{
    if(!part.isMesh)return
    meshes++
    part.geometry.addEventListener('dispose',()=>released++)
  })
  view.scene.add(root)
  view.boatView.boats.set('old',{root,plan,lod:0})
  view.stairShade.stair={id:'old'}
  view.reset()
  assert.equal(view.boatView.boats.size,0)
  assert.equal(root.parent,null)
  assert.ok(meshes>0)
  assert.equal(released,meshes)
  assert.equal(view.stairShade.stair,null)
  assert(!traces.last&&!road.scene)
  assert.equal(traces.ripples.length+view.openLeaves.length,0)
  assert.equal(drops,1)
  assert.deepEqual(view.scene.children,nodes)
  const next={...game,time:2}
  traces.draw(view,next)
  road.draw(view,next)
  assert.equal(traces.last,next)
  assert.equal(road.scene,next)
  assert.equal(traces.ripples.length,1)
})
