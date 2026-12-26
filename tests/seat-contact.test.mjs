import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3 as V} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {outfits,Survivor} from '../src/survivor.js'
import {GRID,SIZE} from '../src/geo.js'
import {peerAction} from '../src/peer-actions.js'
import {sit,stand,restStep,seatDrop,stoolSeat} from '../src/seating.js'
import {changeBuild} from '../src/wardrobe/dna.js'
import {starterDNA} from '../src/wardrobe/identity.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {flat,input,world} from './fixture.mjs'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})

async function rig(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({settings:{motion:true},material:()=>({defines:{}})},name,{root,mesh,animations})
}
const bench={depth:.653,y:.492,span:.49}
const armchair={depth:.759,y:.437,backrest:true}
const stool={depth:.577,y:.713}
const desk={depth:.478,y:.493,stand:[-.173,-1.73],level:.786}
const table={depth:.411,y:.469,stand:[.028,-1.71],level:.805}
const island={depth:.386,y:.696,stand:[.031,-1.595],level:.957}
const chair=k=>({p:[0,-.921],type:'seat',id:'chair',front:[0,1],span:0,floor:0,...k})

function scene(a,k,hz,build,look,remote=false,slope){
  const t=flat(),f=chair(k)
  if(slope){
    for(let i=0;i<=GRID;i++)for(let j=0;j<=GRID;j++)
      t.heights[j*(GRID+1)+i]=slope(SIZE*(i/GRID-.5),SIZE*(j/GRID-.5))
    f.floor=slope(...f.p)
    f.y+=f.floor
  }
  t.fixtures.push(f)
  const g=world({mode:'explore',outfit:a.name,testKit:false},t)
  g.yaw=g.camYaw=Math.PI
  if(f.stand)g.p=f.stand.slice()
  if(build)g.dna=changeBuild(starterDNA(a.name),build)
  if(look)g.wardrobe=dress(look)
  a.reset()
  const dt=1/hz
  let frame=0
  function tick(){
    if(g.seat)restStep(g,input,dt)
    g.time+=dt
    // Peer samples reconstruct the action object every draw, without
    // the local seat fixture or any standing and camera information.
    const state=remote&&g.seat?Object.assign(Object.create(g),peerAction(g)):g
    a.root.position.set(g.p[0]+(++frame%13<4?128:0),g.y,g.p[1])
    a.pose(state,g.time,dt)
    a.root.updateMatrixWorld(true)
  }
  for(let i=0;i<.45*hz;i++)tick()
  assert(sit(g,f))
  while(g.seat?.phase==='approach')tick()
  assert.equal(g.seat.phase,'enter')
  const point=b=>new V().setFromMatrixPosition(b.matrixWorld).sub(a.root.position)
  const idle=()=>{
    for(let i=0;i<hz*1.27;i++)tick()
    assert.equal(g.seat.phase,'idle')
  }
  return {g,tick,idle,point}
}

// Inspect actual fitted garment vertices, including the finger curl applied
// by the wardrobe vertex shader. A wrist joint alone can hide a buried hand.
function contacts(a,g,slope){
  const mesh=a.clothes,{position:p,skinIndex:id,faceMotion,uv}=mesh.geometry.attributes
  const low=[Infinity,Infinity],hands=[[],[]],legs=[[],[]]
  for(let i=0;i<p.count;i++){
    const bone=mesh.skeleton.bones[id.getX(i)].name
    if(!/Hand|Foot|Toe|UpLeg/.test(bone))continue
    const v=new V().fromBufferAttribute(p,i),side=v.x>0?0:1
    if(uv.getX(i)<0){
      const angle=uv.getX(i)*(side?-a.bend.y:a.bend.x)
      const c=Math.cos(angle)-1,s=Math.sin(angle),x=faceMotion.getX(i)*.096,y=faceMotion.getY(i)*.096
      v.x+=c*x-s*y;v.y+=s*x+c*y
    }
    mesh.applyBoneTransform(i,v).applyMatrix4(mesh.matrixWorld)
    if(bone.endsWith('Hand'))hands[side].push(v)
    else if(bone.endsWith('UpLeg'))legs[side].push(v)
    else{
      const floor=slope?slope(v.x-a.root.position.x+g.p[0],v.z-a.root.position.z+g.p[1]):0
      low[side]=Math.min(low[side],v.y-floor)
    }
  }
  return {low,hands,legs}
}

for(const name of Object.keys(outfits)){
  test(name+' transfers weight to the bench and returns to the same aisle in local and peer views',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120]){
      a.view.settings.motion=hz!==30
      const {g,point,tick}=scene(a,bench,hz,'Powerful',16,hz===60)
      const aisle=g.p.slice(),legs=a.feet.legs
      const last=legs.map(k=>point(k.boot)),slide=[0,0],steps=[0,0]
      for(let n=0;g.seat&&n<hz*3;n++){
        if(g.seat.phase==='idle'&&g.seat.time>.23)stand(g)
        tick()
        for(const [j,leg] of legs.entries()){
          const boot=point(leg.boot),level=leg.profile.bottom
          if(boot.y-level<.028&&last[j].y-level<.028)slide[j]+=Math.hypot(boot.x-last[j].x,boot.z-last[j].z)
          if(boot.y-level>.06)steps[j]++
          last[j]=boot
        }
      }
      assert.equal(g.seat,null)
      assert.deepEqual(g.p,aisle)
      assert(steps.every(n=>n>=3))
      assert(slide.every(d=>d<.035),hz+' Hz slide '+slide)
      assert(a.hips.position.y>.86)
    }
  })
  test(name+' rests fitted boots and open hands on the floor, foot rails, thighs and worktops',async()=>{
    const a=await rig(name)
    for(const [seat,build,look,foot] of [[bench,'Powerful',16,0],[armchair,'Skinny',1,0],
      [stool,'Hourglass',27,.247],[desk,'Heavy',18,0],[table,'Powerful',16,0],[island,'Heavy',18,.233]]){
      const {idle}=scene(a,seat,60,build,look,true)
      idle()
      const {low,hands,legs}=contacts(a)
      assert(low.every(y=>Math.abs(y-foot)<.012),look+' sole heights '+low)
      for(const [i,hand] of hands.entries()){
        assert(hand.length&&legs[i].length)
        if(seat.level){
          const bottom=Math.min(...hand.map(p=>p.y))
          assert(Math.abs(bottom-seat.level)<.01,look+' tabletop '+bottom)
        }else{
          let nearest=1
          for(const p of hand)for(const leg of legs[i])nearest=Math.min(nearest,p.distanceToSquared(leg))
          assert(nearest<.031**2,look+' gap '+Math.sqrt(nearest))
        }
      }
    }
  })
}

test('aborting a side step immediately releases input and eases off the last solved pose',async()=>{
  const a=await rig('female-mechanic')
  for(const hz of [30,60,120]){
    const {g,tick,point}=scene(a,desk,hz,'Powerful',18,true)
    for(let i=0;i<hz*.2;i++)tick()
    const lead=a.feet.legs[1].boot
    const hip=point(a.hips),foot=point(lead)
    stand(g,true)
    assert.equal(g.seat,null)
    tick()
    assert(foot.distanceTo(point(lead))<.056)
    assert(hip.distanceTo(point(a.hips))<.021)
    assert(a.seatRelease)
    if(hz===60){
      g.stagger=.21
      tick()
      assert(!a.seatRelease)
      g.stagger=0
    }
    for(let i=0;i<hz*.36;i++)tick()
    assert(!a.seatRelease&&a.hips.position.y>.86)
    assert(Math.abs(point(lead).z)<.2,'a swing boot must never become the resting stance')
  }
})

test('a wardrobe refit on a sloped footpath preserves ground contact and frees the hands to drink',async()=>{
  const a=await rig('hiker'),slope=(x,z)=>.089*x-.066*z
  const {g,idle,tick,point}=scene(a,bench,60,'Heavy',16,false,slope)
  idle()
  const old=point(a.hips)
  g.wardrobe=dress(18)
  tick()
  const {low}=contacts(a,g,slope)
  assert(low.every(y=>Math.abs(y)<.023),'fitted boot clearance '+low)
  assert(point(a.hips).z>old.z+.046,'make room for the pack')
  g.water=10
  assert(g.use('water'))
  const hand=a.driver.arms[0].hand
  const reach=point(hand)
  let lift=0
  for(let i=0;i<160;i++){
    tick()
    lift=Math.max(lift,point(hand).y-reach.y)
  }
  assert(lift>.26,'water should take priority over the resting hand')
  assert(point(hand).distanceTo(reach)<.045)
})

test('the high stool checks the seated camera height and releases the orbit on manual input',()=>{
  const g=world({mode:'explore'}),s=chair(stool),cast=g.space.cast.bind(g.space)
  const y=1.23-seatDrop(s,0)
  assert(y>1.1&&y<1.14)
  assert(stoolSeat({seat:s,depth:.734},0))
  assert(!stoolSeat({seat:bench,depth:.76},-.18))
  let checked=0
  g.space.cast=(p,h,to,...args)=>{
    if(Math.abs(h-y)<.001){
      checked++
      // A counter blocks the straight standing view once seated.
      return Math.abs(to[0])>.7?1:.14
    }
    return cast(p,h,to,...args)
  }
  assert(sit(g,s))
  assert(checked>=2&&Math.abs(Math.sin(g.seat.view.to))>.4)
  g.camYaw+=.16
  const manual=g.camYaw
  restStep(g,input,1/60)
  assert.equal(g.seat.view,null)
  assert.equal(g.camYaw,manual)
  stand(g)
  g.walkView=true
  assert(sit(g,s))
  assert(!g.seat.view)
})
