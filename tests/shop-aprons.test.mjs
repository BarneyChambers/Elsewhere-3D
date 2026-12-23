import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {add,basis,centerBox,dist2,inShape,line,polygon,rect,segDist2,tile} from '../src/geo.js'
import {shopAprons} from '../src/shop-aprons.js'
import {roadContact} from '../src/road-grip.js'
import {kerbs} from '../src/roadside.js'

const street=line('road',[[-40,0],[40,0]],{highway:'residential',sidewalk:'both'})
const approach=line('shop/access',[[0,0],[0,8]],{highway:'footway',access:'customers'})
const lot=polygon('shop',rect([0,12],[1,0],10,8),{building:'retail'})
const box=centerBox([0,0],64)
function survey({f=lot,road=street,access=approach,other=[],bounds=box}={}){
  return shopAprons({box:bounds,paths:[access,road],ids:new Map([[f.id,f]]),blocks:[f,...other]})
}

test('shop paving reaches the edge of the customer footway on both sides of a sector seam',()=>{
  const west=survey({bounds:centerBox([-64,0],64)})
  const east=survey({bounds:centerBox([64,0],64)})
  assert.equal(west.length,1)
  assert.deepEqual(east,west)
  assert.deepEqual(survey({f:{...lot,p:lot.p.toReversed()}})[0].box,east[0].box)
  for(const side of [-1,1]){
    for(const y of [5.35,5.49,7.98])assert.ok(inShape([4.8*side,y],west[0]))
    for(const point of [[5.02*side,6],[4.8*side,4.93],[4.8*side,8.4]])
      assert.ok(!inShape(point,west[0]))
  }
  const walk=line('sidewalk',[[-16,4.6],[16,4.6]],{highway:'footway',footway:'sidewalk'})
  const access=line(approach.id,[[0,4.6],[0,8]],approach.tags)
  assert.ok(inShape([4.8,5.4],survey({road:walk,access})[0]))
})

test('an angled shop keeps both ends on the same pavement with the same overlap',()=>{
  const road=line('angled',[[-30,-2],[30,2]],street.tags)
  for(const p of [road.p,road.p.toReversed()]){
    const [apron]=survey({road:{...road,p}})
    for(const end of apron.p.slice(2)){
      const distance=Math.sqrt(segDist2(end,...p))
      assert.ok(Math.abs(distance-5.125)<.00001)
    }
  }
})

test('forecourts do not replace private lawns, vehicles, folded access paths or a water edge',()=>{
  const privatePath={...approach,tags:{...approach.tags,access:'private'}}
  const drive={...approach,tags:{highway:'service',access:'customers'}}
  const fold=line(approach.id,[[0,0],[2,3],[0,8]],approach.tags)
  for(const access of [privatePath,drive,fold])assert.deepEqual(survey({access}),[])
  for(const tags of [{sidewalk:'no'},{bridge:'yes'},{tunnel:'yes'},{sidewalk:'separate'}])
    assert.deepEqual(survey({road:{...street,tags:{...street.tags,...tags}}}),[])
  for(const tags of [{natural:'water'},{building:'house'}]){
    const neighbour=polygon('neighbour',rect([3,6.5],[1,0],1,1),tags)
    assert.deepEqual(survey({other:[neighbour]}),[])
  }
  const deep=polygon(lot.id,rect([0,18],[1,0],10,8),lot.tags)
  assert.deepEqual(survey({f:deep,access:line(approach.id,[[0,0],[0,14]],approach.tags)}),[])
})

test('the footway drops to a flush stone while driveways and public crossings remain open',()=>{
  const inspect=paths=>{
    const paved={...street,pavedVerge:true,tags:{highway:'residential'}}
    const sector={box,fs:[paved,...paths],near:new Batch(),owns:()=>true,h:()=>0,seed:94}
    const u=[1,0]
    kerbs(sector,paved,u,basis(street.p[0],u),25,55,80,1)
    const {data}=sector.near.bake(),h=[]
    for(let i=0;i<data.length;i+=STRIDE)
      if(data[i+8]===T.slab&&Math.abs(data[i])<.9&&data[i+2]>0&&data[i+1]>0)h.push(data[i+1])
    return h
  }
  const at=inspect([approach])
  assert.ok(at.length>0&&Math.max(...at)<.017)
  assert.ok(Math.max(...inspect([]))>.04)
  const drive={...approach,tags:{highway:'service',service:'driveway',access:'private'}}
  const crossing={...approach,tags:{highway:'footway',footway:'crossing'}}
  for(const road of [drive,crossing])assert.deepEqual(inspect([approach,road]),[])
})

test('the Малинка corner shop has paving under its windows and the same tyre contact behind the kerb',()=>{
  const p=[3968133.599783628,-1348323.6388635729],world=new World('Salt-1XQQGTC')
  const d=new Land(world).generate(...p.map(tile),0)
  const door=d.doors.find(f=>f.id==='p0/74/-25/budbxa7~baabbbabb/lot1-14')
  assert.ok(door?.store)
  const q=add(add(door.p,door.out,1.2),door.u,3)
  assert.ok(d.shopAprons.some(f=>inShape(q,f)&&f.p.every(r=>dist2(r,door.p)<60)))
  d.roads=d.features.filter(f=>f.kind==='line'&&f.tags.highway)
  const space={get:()=>d}
  const edge=add(add(door.p,door.out,3.61),door.u,3)
  for(const winter of [true,false])for(const wet of [false,true])
    assert.equal(roadContact(space,q,winter,wet),roadContact(space,edge,winter,wet))
})
