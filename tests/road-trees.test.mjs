import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {canopy} from '../src/aerial.js'
import {plantingSpace} from '../src/flora.js'
import {line,point,polygon,centerBox,dist2,segDist2,width} from '../src/geo.js'

const road=line('road',[[-190,0],[40,0],[92,0],[180,88]],{highway:'primary',width:9})
const orchard=polygon('orchard',[[-52,-49],[175,-49],[175,53],[-52,53]],{landuse:'orchard'})
const cross=line('cross',[[65,-140],[65,131]],{highway:'service',width:6})
const tree=(id,p)=>point(id,p,{natural:'tree',height:'9'})
const features=[orchard,tree('mapped',[3,0]),tree('safe',[18,26]),tree('edge',[63.9,14]),road,cross]
function clear(p){
  for(const f of [road,cross])for(let k=1;k<f.p.length;k++){
    assert.ok(segDist2(p,f.p[k-1],f.p[k])>(width(f.tags)*.5+.48)**2,f.id+' at '+p)
  }
}
test('orchard rows and mapped trees leave a clear road across bends, junctions and sector edges',()=>{
  const w=new World('Road orchard')
  w.query=()=>features
  const land=new Land(w)
  const sectors=[land.generate(0,0,0),land.generate(1,0,0)]
  const trees=sectors.flatMap(s=>s.solids.filter(t=>t.a===t.b&&t.h>=2.5).map(t=>t.a))
  assert.ok(trees.length>90)
  assert.ok(trees.some(p=>dist2(p,[18,26])<.00001))
  for(const p of trees)clear(p)
  for(const s of sectors)for(const f of s.containers)if(f.kind==='crops'||f.kind==='woodland')clear(f.p)
  const crowns=canopy(land,features,[0,0],154)
  assert.ok(crowns.some(c=>dist2(c[0],[18,26])<.00001))
  for(const [p] of crowns)clear(p)
})

test('road clearances account for trunk size, paved areas, bridges, turning circles and tunnels',()=>{
  const tile={box:centerBox([0,0],64),fs:[road,
    point('turn',[17,-23],{highway:'turning_circle',diameter:19}),
    polygon('square',[[-5,8],[7,8],[7,18],[-5,18]],{'area:highway':'pedestrian'}),
    line('bridge',[[-34,34],[34,34]],{highway:'residential',bridge:'yes'}),
    line('tunnel',[[-34,45],[34,45]],{highway:'residential',tunnel:'yes'})]}
  for(const p of [[0,0],[0,4.6],[8,-23],[5,10],[7.2,17],[16,34]])assert.ok(!plantingSpace(tile,p),p.join())
  assert.ok(plantingSpace(tile,[0,45]))
  assert.ok(plantingSpace(tile,[0,5.7],4))
  assert.ok(!plantingSpace(tile,[0,5.7],22))
})
