import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Space} from '../src/space.js'
import {rect,random,dir} from '../src/geo.js'

test('collision lookup keeps moving and parked vehicle sides in resolution order across cells',()=>{
  const space=new Space(),r=random(4711)
  const cars=Array.from({length:14},(_,i)=>({id:'test-'+i,p:[r(-16,16),r(-16,16)],u:dir(r(-3,3)),y:1}))
  space.setDynamic(cars.map(vehicle=>({...vehicle,vehicle,w:4.4,d:1.8,h:1.6})))
  for(let i=0;i<80;i++){
    const car=cars[i%cars.length]
    car.p=[r(-12,12),r(-12,12)];car.u=dir(r(-3,3));space.reposition(car)
    for(const radius of [0,.4,1,2.75,2.76,11]){
      const p=i%4?car.p:[8,-8],seen=[]
      space.each(p,radius,s=>{seen.push(s.order)})
      const expected=space.dynamic.filter(s=>s.x0<=p[0]+radius&&s.x1>=p[0]-radius&&s.z0<=p[1]+radius&&s.z1>=p[1]-radius)
      assert.deepEqual(seen,expected.map(s=>s.order))
    }
  }
  space.setDynamic([])
  assert.equal(space.vehicleCells.size,0)
})

test('a room can reach into an adjacent sector loaded before its owner and disappear on eviction',()=>{
  const space=new Space()
  const a={key:'0:0',origin:[0,0],solids:[],rooms:[],wrecks:[],features:[],shore:null}
  const room={p:rect([64,0],[1,0],8,10),box:[60,-5,68,5]}
  const b={...a,key:'1:0',origin:[128,0],rooms:[room]}
  const c={...a,key:'0:1',origin:[0,128]}
  space.add(a);space.add(c)
  assert.equal(space.room([63,0]),null)
  space.add(b)
  for(const x of [60.1,63,64,67])assert.equal(space.room([x,0]),room)
  space.remove(b.key)
  assert.equal(space.room([63,0]),null)
})
