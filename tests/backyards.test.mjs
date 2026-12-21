import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,dist,line,polygon,rect,sub,tileAt} from '../src/geo.js'
import {roomWalls} from '../src/interior.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {backyards} from '../src/backyards.js'
import {yardScene} from '../src/yard-props.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'

const ledger='Ledger-17'
const world=new World(ledger)
function yard(){
  const f=polygon('p1/39/-219/b6x8co2~bb/lot5-2',[[-5,0],[5,0],[5,7],[-5,7]],{building:'detached'})
  const windows=[{x:3.55,w:1.47,b:.81},{x:6.45,w:1.47,b:.81}]
  const walls=roomWalls(f,[windows,[],[{x:5,w:1.4,b:0,door:true}],[]])
  const room={id:f.id,walls:[walls[0],walls[2]],architecture:'timber',tier:1,y:.085}
  return {
    rooms:[room],district:{},world,seed:world.s,ids:new Map([[f.id,f]]),
    blocks:[f],fs:[f],box:[-64,-64,64,64],paths:[],tracks:[],scenery:[],fixtures:[],doors:[],entrances:[],
    vehicles:[],spawns:[],containers:[],yardSpace:[],solids:[],shadows:[],
    h:()=>0,base:new Batch(),near:new Batch(),bodies:[],
    obstacle(p,u,w,d,y,h){this.bodies.push({p,u,w,d,y,h})}
  }
}

test('yard work uses a real pier, and leaves room for a walker in front',()=>{
  const t=yard()
  const [s]=backyards(t)
  assert.equal(s.kind,'game')
  assert.deepEqual(s.p,[0,-.92])
  assert(t.bodies.length>0)
  for(const c of t.bodies){
    assert(c.p[1]-c.d/2> -1.41)
    assert(c.p[1]+c.d/2< -.47)
    assert(c.y<=0&&c.y+c.h>.25)
  }
  const path=line('pavement',[[-10,-3],[10,-3]],{highway:'footway',width:2})
  const shared=polygon('neighbour',rect([0,-5],[1,0],10,10),{building:'apartments'})
  for(const change of [
    t=>t.rooms[0].walls[0].holes[0].w=2.57,
    t=>t.rooms[0].walls[0].holes[0].door=true,
    t=>t.paths.push(path),
    t=>t.box[1]=-3.45,
    t=>t.entrances.push({p:[[.4,-1.38]]}),
    t=>t.blocks.push(shared),
    t=>t.fs.push(shared),
    t=>t.h=p=>p[0]*.31,
    t=>t.solids.push({a:[-1,-2.4],b:[1,-2.4],h:1.3,r:.15}),
    t=>t.fixtures.push({p:[.5,-1]}),
    t=>t.containers.push({p:[-.25,-1]}),
    t=>t.scenery.push({p:[1,-.3],key:'planter'}),
    t=>t.vehicles.push({p:[1,-3]})
  ]){
    const v=yard()
    change(v)
    backyards(v)
    assert.deepEqual(v.bodies,[],String(change))
    assert.equal(v.base.n,0)
  }
})

test('where a window box rules out hard props the apron is walkable and follows a mild grade',()=>{
  const pave=h=>{
    const t=yard()
    t.h=h
    t.scenery.push({p:[1,-.3],key:'planter'})
    const places=backyards(t)
    assert.equal(t.bodies.length,0)
    return {t,places}
  }
  const h=([x,z])=>x*.042-z*.017
  const {t,places}=pave(h)
  assert.equal(places.length,1)
  assert(t.near.n>0)
  const a=t.near.bake().data
  for(let i=0;i<a.length;i+=STRIDE){
    const offset=a[i+1]-h([a[i],a[i+2]])
    assert(offset>.018&&offset<.047)
  }
  // A sharp ridge runs through the middle of a single slab.
  const {t:bank}=pave(([x])=>.19*Math.max(0,1-Math.abs(x)*3))
  assert.equal(bank.near.n,0)
})

test('a dense block has a fixed geometry budget and repeats in a different address order',()=>{
  function block(reverse){
    const t=yard()
    const template=t.rooms.pop(),source=t.blocks.pop()
    for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
      const id=source.id+'/'+i+'/'+j
      const f=polygon(id,source.p.map(p=>add(p,[i*13,j*13])),source.tags)
      const w=roomWalls(f,[template.walls[0].holes])[0]
      t.blocks.push(f)
      t.ids.set(id,f)
      t.rooms.push({...template,id,walls:[w]})
    }
    t.fs=t.blocks
    if(reverse)t.rooms.reverse()
    const places=backyards(t)
    assert(places.length>=8&&places.length<=24)
    assert(t.base.indices.length+t.near.indices.length<=6000*3)
    for(const [i,a] of places.entries())for(const b of places.slice(i+1)){
      const min=a.kind===b.kind&&a.kind!=='apron'?33:8.6
      assert(dist(a.p,b.p)>=min)
    }
    return places
  }
  assert.deepEqual(block(false),block(true))
})

test('heavy parts stay visible during detail streaming and every group fits the wall envelope',()=>{
  for(const kind of ['wood','wash','pots','game','paint','dispatch','repair','bottles','cartons']){
    for(const seed of [12,941]){
      const t=yard(),site={p:[0,0],u:[1,0],out:[0,1]},style={ink:0x274548}
      yardScene(t,site,kind,style,seed)
      const replay=yard()
      replay.near=new BatchLayout()
      yardScene(replay,site,kind,style,seed)
      assert.deepEqual(replay.base.bake(),t.base.bake())
      assert.deepEqual(replay.bodies,t.bodies)
      assert.equal(replay.near.n,t.near.n)
      assert.equal(replay.near.indices.length,t.near.indices.length)
      assert(t.bodies.length>0&&t.bodies.length<=3)
      assert(t.base.indices.length>90&&t.base.indices.length+t.near.indices.length<=600*3)
      for(const m of [t.base,t.near]){
        const a=m.bake().data
        assert(a.every(Number.isFinite))
        for(let i=0;i<a.length;i+=STRIDE){
          const x=Math.abs(a[i]),y=a[i+1],z=a[i+2]
          assert(x<1.5&&z>-.745&&z<1.256,kind+' footprint')
          if(y>.66)assert(x<.46,kind+' above sill at '+x)
        }
      }
    }
  }
})

test('the Karlsbygatan lane stays open beside the checkerboard in both streaming passes',()=>{
  const land=new Land(world),i=4746,j=-26911
  const full=land.generate(i,j,0,'explore'),coarse=land.generate(i,j,0,'explore','coarse')
  const detail=land.generate(i,j,0,'explore','near')
  assert.deepEqual(coarse.base,full.base)
  assert.deepEqual(coarse.solids,full.solids)
  assert.deepEqual(coarse.detailLayout,[detail.data.length/STRIDE,detail.indices.length])
  assert.deepEqual(detail,full.near)
  const site=[607493,-3444561]
  const rug=detail.data.some((m,k,a)=>k%STRIDE===8&&m===T.rug&&dist(add(full.origin,[a[k-8],a[k-6]]),site)<2)
  assert(rug)
  assert(full.solids.some(s=>s.shape&&dist(s.a,site)<.6&&Math.abs(s.h-.613)<.001))
  walk(coarse,null,[607501.4,-3444563.9],[607485,-3444561.6])
})

function walk(d,e,a,b){
  const space=new Space()
  space.add(d)
  if(e)space.add(e)
  for(const [p,q] of [[a,b],[b,a]])assert(dist(space.move(p,sub(q,p),space.ground(p)),q)<.001)
}

test('market deliveries and the boreal service yard preserve two-way movement, including over a sector seam',()=>{
  const market=new Land(new World('Harbor-49')).generate(44884,44487,0,'explore')
  walk(market,null,[5745114,5694302],[5745110,5694315])
  const land=new Land(new World('Cinder-FOEUUC')),i=-33598,j=-22276
  const d=land.generate(i,j,0,'explore'),e=land.generate(i-1,j,0,'explore','coarse')
  const a=[-4300602,-2851361],b=[-4300610,-2851373]
  assert.equal(tileAt(a),d.key)
  assert.equal(tileAt(b),e.key)
  walk(d,e,a,b)
})
