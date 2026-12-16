import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {canyonPoint,canyonSample} from '../Elsewhere/src/canyons.js'
import {buildCanyons,canyonTint} from '../src/canyons.js'
import {Land} from '../src/tiles.js'
import {groundInk,mats,paint} from '../src/ground.js'
import {STRIDE,T,canyonStone} from '../src/mesh.js'
import {centerBox,tile,tileAt} from '../src/geo.js'

const w=new World('Halcyon'),land=new Land(w),slot=w.canyon('slot'),gorge=w.canyon('gorge')
function surfaceVertices(sector,material){
  const result=[],{data,indices}=sector.base
  assert.ok(indices.every(i=>i<data.length/STRIDE))
  for(let k=0;k<data.length;k+=STRIDE){
    if(data[k+8]!==material)continue
    const [x,y,z,a,b,c,u,v]=data.subarray(k,k+8)
    assert.ok(Number.isFinite(x+y+z+u+v))
    assert.ok(Math.abs(Math.hypot(a,b,c)-1)<.001)
    result.push([x+sector.origin[0],y,z+sector.origin[1],u,v])
  }
  return result
}

test('the slot walls meet across a sector seam and leave the surveyed trail clear',()=>{
  const first=tileAt(slot.p)
  let end
  for(let x=3;x<=200;x+=3){
    end=canyonPoint(slot,x)
    if(tileAt(end)!==first)break
  }
  assert.notEqual(tileAt(end),first)
  const seam=new Map(),sides=new Set()
  let matches=0
  for(const p of [slot.p,end]){
    const sector=land.generate(...p.map(tile),0)
    const walls=surfaceVertices(sector,T.slotWall)
    assert.ok(walls.length)
    for(const [x,y,z,along,t] of walls){
      const s=canyonSample(slot,x,z),side=Math.sign(s.lateral)
      assert.ok(Math.abs(s.along-along)<.001)
      assert.ok(Math.abs(s.lateral)>s.width/2-.37)
      if(t===0){
        sides.add(side)
        assert.ok(y<s.level)
      }
      if(t===1)assert.ok(Math.abs(y-s.level-s.depth)<.5)
      const key=side+'/'+along+'/'+t
      if(sector.key===first)seam.set(key,[x,y,z])
      else if(seam.has(key)){
        const [a,b,c]=seam.get(key)
        assert.ok(Math.hypot(x-a,y-b,z-c)<.0001)
        matches++
      }
    }
  }
  assert.equal(sides.size,2)
  assert.ok(matches>10)
})

test('a river gorge has fractured ledges, basin scree and a stable terrain tint',()=>{
  const bank=gorge.features.find(f=>f.canyon.part==='bank').p[0]
  const d=land.generate(...bank.map(tile),0)
  assert.ok(surfaceVertices(d,T.gorgeWall).length)
  assert.ok(surfaceVertices(d,T.stone).length)
  const t=canyonSample(gorge,...bank)
  assert.ok(canyonTint(gorge,t)>0)
  assert.equal(canyonTint(gorge,t),canyonTint(gorge,{...t,lateral:-t.lateral}))
})

test('the dry wash and hiking track paint sand over the local rock without painting water',t=>{
  const strokes=[],fills=[]
  globalThis.Path2D=class{moveTo(){} lineTo(){} closePath(){}}
  globalThis.OffscreenCanvas=class{
    getContext(){return this}
    save(){} restore(){} beginPath(){} setTransform(){} fillRect(){} setLineDash(){}
    stroke(){strokes.push(this.strokeStyle)}
    fill(){fills.push(this.fillStyle)}
    getImageData(){return {data:new Uint8ClampedArray(64)}}
    isContextLost(){return true}
  }
  t.after(()=>{delete globalThis.OffscreenCanvas;delete globalThis.Path2D})
  const sector={origin:slot.p,box:centerBox(slot.p,64),fs:slot.features,canyons:[slot],
    owns:()=>false,shadows:[],env:{biome:'scrub'}}
  buildCanyons(sector)
  paint(sector,4)
  const index=Object.keys(canyonStone).indexOf(slot.rock)
  assert.ok(fills.includes('rgb('+groundInk(mats.rock)+',193,'+(166+8*index)+')'))
  assert.ok(strokes.length>=4&&strokes.every(s=>s.startsWith('rgb('+groundInk(mats.sand)+',')))
  assert.ok(strokes.some(s=>s.endsWith(',184)'))&&strokes.some(s=>s.endsWith(',234)')))
})
