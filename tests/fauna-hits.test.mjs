import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {world,flat,advance} from './fixture.mjs'
import {makeAnimal,species} from '../src/habitats.js'
import {switchGun} from '../src/field-kit.js'
import {DataUtils,Matrix4,Vector3} from 'three'
import {animalFalls} from '../src/cattle-pose.js'
import {skinDepth} from '../src/fauna-skin.js'
import {VehicleHull} from '../src/vehicle-contact.js'
import {sweepAnimal} from '../src/wildlife-contact.js'
import {animalBody,animalDepth,animalTime} from '../src/cattle.js'
import {readAnimal,pose} from '../src/wildlife-view.js'

function scene(kind,range=10,tile=flat()){
  const g=world({mode:'explore'},tile)
  const air=kind==='bat'||kind==='hooded-crow'?3.4:0
  const a=makeAnimal(kind,[0,-range],air,77)
  Object.assign(a,{air,action:air?'fly':'idle',size:1,phase:0,yaw:Math.PI/2})
  g.wildlife.animals.push(a)
  g.wildlife.refresh=60
  switchGun(g,'Digit7')
  g.aim={p:[0,0],y:air+species[kind].focus,axis:[0,0,-1]}
  return {g,a}
}
const kinds=Object.keys(species)
test('a direct hit, the falling pose, stats and saved damage cover every species',()=>{
  for(const kind of kinds){
    const {g,a}=scene(kind)
    g.horde.shoot()
    assert.ok(g.shotFX.hit&&a.down,kind)
    assert.equal(g.stats.kills,0)
    assert.equal(a.air,0)
    assert.equal(a.y,0)
    const h=world({mode:'explore',saved:JSON.parse(JSON.stringify(g.snapshot()))})
    assert.equal(h.livestock.hurt[a.id],animalBody[kind].health)
    const count=g.drops.length
    g.cooldown=0;g.horde.shoot()
    assert(!g.shotFX.hit)
    assert.equal(g.drops.length,count)
  }
})

test('a snowfield encounter beyond the old 46 metre cutoff still respects walls and terrain',()=>{
  for(const impediment of ['clear','wall','hill']){
    const tile=flat(0,0,impediment==='wall'?[{a:[-3,-24],b:[3,-24],h:5,r:.05,y:0}]:[])
    if(impediment==='hill')tile.heights.fill(8,18*65,22*65)
    const {g,a}=scene('reindeer',59,tile)
    g.horde.shoot()
    assert.equal(a.down===true,impediment==='clear',impediment)
    assert.equal(g.shotFX.hit,impediment==='clear')
  }
})

test('blast events include airborne and terrestrial wildlife and stop at solid scenery',()=>{
  for(const kind of kinds){
    const {g,a}=scene(kind)
    g.effects.detonate(g,{p:[0,-9],y:a.y+.5,fast:true})
    assert(a.down,kind)
    const blocked=scene(kind,10,flat(0,0,[{a:[-2,-9.6],b:[2,-9.6],h:8,y:0,r:.05}]))
    blocked.g.effects.detonate(blocked.g,{p:[0,-9],y:blocked.a.y+.5,fast:true})
    assert(!blocked.a.down)
  }
})

test('real movement detects a close crossing before the animal can flee, even with live alert timers',()=>{
  for(const kind of kinds)for(const speed of [-17,18]){
    const {g,a}=scene(kind)
    const v={id:'test',type:'car',model:0,p:[0,0],v:speed,u:[0,-1],y:0,yaw:0,hp:100,fuel:80}
    g.vehicles.test=v;g.driving=v.id;g.reindex()
    Object.assign(a,{p:[0,-3.4*Math.sign(speed)],yaw:0,air:0,y:0,sense:0})
    advance(g,.25,{},30)
    assert(a.down,kind+' at '+speed)
    assert(v.hp<100)
  }
})

// Project a real triangle independently with the render matrix. Aim
// through its centroid, even if some other triangle occludes that face.
function mark(model,a){
  const matrix=pose(a,model.clips,[0,0]).clone()
  const {index,attributes:{position,rigJoints:j}}=model.meshes[a.lod]
  const {data,width}=model.poses.image,frame=matrix.elements[3],t=matrix.elements[7]
  matrix.elements[3]=matrix.elements[7]=0
  const old=pose({...a,action:a.last,phase:a.previous},model.clips,[0,0]).elements
  const row=Math.round(old[3]+old[7])
  function vertex(i){
    const k=index.getX(i),p=new Vector3().fromBufferAttribute(position,k)
    const bone=(n,r)=>{
      const s=r*width*4+n*16
      const m=new Matrix4().fromArray(Array.from(data.subarray(s,s+16),DataUtils.fromHalfFloat))
      return p.clone().applyMatrix4(m)
    }
    const at=r=>bone(j.getX(k),r).lerp(bone(j.getY(k),r),j.getZ(k))
    return at(frame).lerp(at(frame+1),t).lerp(at(row),a.blend).applyMatrix4(matrix)
  }
  let area=0,point
  for(let i=0;i<index.count;i+=Math.max(3,Math.floor(index.count/96)*3)){
    const x=vertex(i),y=vertex(i+1),z=vertex(i+2)
    const size=Math.abs((y.x-x.x)*(z.y-x.y)-(z.x-x.x)*(y.y-x.y))
    if(size>area&&Math.min(x.y,y.y,z.y)>.02){
      point=x.add(y).add(z).divideScalar(3)
      area=size
    }
  }
  return point
}
test('rays through real triangles hit both levels of every animated skin at an arbitrary blended pose',()=>{
  for(const kind of kinds){
    const data=readFileSync('assets/wildlife/'+kind+'.bin')
    const model=readAnimal(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
    const actions=Object.keys(model.clips)
    animalFalls(model,kind)
    const depth=skinDepth(model)
    for(const lod of [0,1]){
      const {g,a}=scene(kind,lod?51:10)
      Object.assign(a,{yaw:lod?1.31:-.38,size:lod?.91:1.05,pitch:.12,bank:-.08,phase:.431,
        action:actions.at(-1),last:actions[0],previous:.32,blend:.37,skinDepth:depth,lod})
      const q=mark(model,a)
      assert(q,kind)
      const axis=q.clone().sub(new Vector3(0,1.3,0)).normalize().toArray()
      const aim=g.aim={p:[0,0],y:1.3,axis}
      const d=animalDepth(a,aim,60)
      assert(d>6&&d<54,kind+' '+lod+' '+d)
      assert.equal(animalDepth(a,{...aim,p:[6,0]},60),Infinity)
      assert(animalTime(g,aim,[q.x*1.1,q.z*1.1],1.3+(q.y-1.3)*1.1,1)<1)
      g.horde.shoot()
      assert(g.shotFX.hit&&a.down,kind+' '+lod)
      assert.equal(animalDepth(a,aim,60),Infinity)
    }
  }
})

test('a low crossing flight can clear the bonnet then touch the cabin, including between frames',()=>{
  const car={id:'ride',model:0,p:[0,0],u:[0,-1],yaw:0,y:0,v:24}
  const hull=new VehicleHull(car,null,.25)
  const a=makeAnimal('hooded-crow',[0,3],1.18,71)
  a.yaw=0
  const hit=sweepAnimal(hull,a)
  assert(hit&&hit.t>.25&&hit.t<.5)
  a.y=2.51
  assert.equal(sweepAnimal(hull,a),undefined)
  a.p=[0,.7];a.y=1.23
  const landing=sweepAnimal(hull,a,[0,.7],1.73)
  assert(landing&&landing.t>.55)
})
