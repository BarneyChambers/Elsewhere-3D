import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {depthAt} from '../src/swim.js'
import {GRID,HALF,SIZE,add,basis,centerBox,dir,lerp,mix,sub,surface,tile,unit} from '../src/geo.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<.0005,a+' versus '+b)

test('each waterfall has a clear sheet, surveyed wet footing and a level swimmable plunge pool',()=>{
  const w=new World('Halcyon'),land=new Land(w),space=new Space()
  function ground(p){
    if(!space.get(p))space.add(land.generate(...p.map(tile),0))
    const d=space.get(p)
    return surface(d.heights,d.origin,...p)
  }
  const tour=w.waterfallDestinations()
  assert.equal(tour.length,6)
  for(const {feature:{fall}} of tour){
    const {lip,foot,steps,pool,radius,tail}=fall
    const point=basis(lip,unit(sub(foot,lip)))
    for(let i=1;i<steps.length;i++){
      const [x,y,width]=steps[i-1],[end,level,span]=steps[i]
      for(const t of [0,.25,.5,.75,1]){
        const along=mix(x,end,t),edge=mix(width,span,t)/2,h=mix(y,level,t)
        for(const side of [-.98,0,.98]){
          const p=point(along,side*edge)
          assert.ok(ground(p)<h+.001,fall.type+' bed cuts through the water')
          assert.ok(space.water(p),fall.type+' wet cross section')
          near(space.height(p),h)
        }
      }
    }
    for(let i=0;i<40;i++)near(ground(add(pool,dir(i*Math.PI/20),radius)),tail)
    near(ground(pool),tail)
    assert.equal(depthAt(space,pool),1)
    const bank=add(pool,unit([foot[1]-lip[1],lip[0]-foot[0]]),radius+1)
    ground(bank)
    assert.equal(space.water(bank),false)
  }
})

test('the two halves of a real cross-sector fall agree on grade, width and navigation',()=>{
  const w=new World('Jacaranda'),land=new Land(w),space=new Space()
  const f=w.query(centerBox([-6819810,-948929],4),19).find(f=>f.id==='brook/-236/326/4824/fall')
  const {lip,foot}=f.fall
  const north=land.generate(...lip.map(tile),0),south=land.generate(...foot.map(tile),0)
  assert.equal(north.origin[1]+SIZE,south.origin[1])
  for(let i=0;i<=GRID;i++)assert.equal(north.heights[GRID*(GRID+1)+i],south.heights[i])
  for(const d of [south,north])space.add(d)
  for(let i=0;i<=20;i++){
    const p=lerp(lip,foot,i/20)
    assert.ok(space.water(p))
    near(space.height(p),w.watercourseAt(...p).elevation)
  }
  for(const d of [north,south]){
    const channel=d.channels.find(c=>c.id===f.channel)
    assert.equal(channel.widths.length,channel.p.length)
    const left=d.origin[0]-HALF,top=d.origin[1]-HALF
    for(let x=Math.round(lip[0])-7;x<Math.round(lip[0])+9;x++)for(let z=-948933;z<=-948922;z++){
      if(z<top||z>=top+SIZE)continue
      const p=[x,z]
      assert.equal(Boolean(d.shore[x-left+(z-top)*SIZE]),space.water(p))
      assert.equal(space.water(p),w.watercourseAt(...p).bankDistance<0)
    }
  }
})
