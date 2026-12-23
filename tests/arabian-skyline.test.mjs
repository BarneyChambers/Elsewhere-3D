import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {cityRoof,distantRoof,raisedRoof} from '../src/city-roofs.js'
import {officeHood} from '../src/arabian-towers.js'
import {courtyardRoof} from '../src/arabian-roofs.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {applyWindows,windowStyles} from '../src/horizon-windows.js'
import {overviewVenue,tenantIndex} from '../src/venues/sites.js'
import {add,centerBox,centroid,polygon} from '../src/geo.js'

function outline(f,a,base,height,levels,origin,blocks,roof,venue){
  const points=[],indices=[]
  districtOutline(f,a,base,height,levels,origin,(...p)=>points.push(p)-1,indices,blocks,roof,venue)
  assert.equal(indices.length%3,0)
  assert(indices.every(i=>i>=0&&i<points.length))
  assert(points.every(v=>v.length>=5&&v.slice(0,5).every(Number.isFinite)&&(v[5]===undefined||Number.isInteger(v[5]))))
  return points
}

test('low merchant rooms and stepped hillside ends survive beyond the street mesh',()=>{
  const tags={building:'house','roof:shape':'gabled'}
  const f=polygon('low',[[0,0],[17,0],[17,13],[0,13]],tags)
  const block=polygon('other',[[1,-5],[19,-5],[19,-.64],[1,-.64]],tags)
  for(const district of ['coastal','hillside','courts','souk']){
    const a={quarter:{region:'ar',district,form:'merchant'},city:{hot:true},seed:83,block:7,variant:3,
      c:0xd9c492,trim:0xffeac4,ink:0x783e28,pattern:{tier:2,columns:3,windows:2,balcony:5}}
    const at=(y,origin,blocks)=>outline(f,a,y,6.48,2,origin,blocks)
    const low=at(-3,[0,0],[]),high=at(997,[230,-121],[])
    assert(low.length>0)
    assert.equal(at(-3,[0,0],[block]).length,0)
    assert.equal(low.length,high.length)
    const top=Math.max(...low.map(v=>v[1]))
    assert.equal(top>3.481,district==='hillside'||district==='coastal')
    assert(top<3.48+3.6)
    for(let i=0;i<low.length;i++){
      const [x,y,z]=low[i],[u,v,w]=high[i]
      assert(Math.abs(u+230-x)+Math.abs(v-1000-y)+Math.abs(w-121-z)<1e-6)
    }
  }
})

test('timber screens and shaded galleries keep the occupied bays on the true floor grid',()=>{
  const tags={building:'house','roof:shape':'gabled'}
  const f=polygon('room',[[0,0],[14,0],[14,13],[0,13]],tags)
  const {courtyard,balcony}=windowStyles
  for(const [district,form,rail,style,columns,count] of [
    ['courts','merchant',0,courtyard,[3,4],8],
    ['souk','merchant',3,courtyard,[0,5],8],
    ['souk','merchant',1,balcony,[0,5],6],
    ['coastal','walkup',1,courtyard,[0,2],8]
  ]){
    const a={quarter:{region:'ar',district,form},city:{hot:true},seed:210,block:16,variant:3,
      c:0xd9c492,trim:0xffeac4,ink:0x783e28,pattern:{tier:2,columns:3,windows:2,balcony:rail}}
    for(const [base,origin] of [[927,[0,0]],[-4,[-251,113]]]){
      const points=outline(f,a,base,6*3.2,6,origin,[])
      const panes=points.filter(p=>p[5])
      assert.equal(panes.length,count)
      assert.equal(points.filter(p=>p[4]===2||p[4]===6).length,count)
      const slope=new Int8Array(count*4),cols=new Set()
      applyWindows(slope,panes.flatMap((v,i)=>[i,v[5]]))
      for(const [i,p] of panes.entries()){
        const [col,row,levels,code]=slope.subarray(4*i,4*i+4)
        cols.add(col)
        assert.equal(Math.floor(-code/8),style)
        assert.equal(levels,6)
        assert.equal(row,Math.round((p[1]-base)*8/3.2))
        assert(row>=8&&row<=48)
        // The seaward walk-up starts its second bay a storey higher.
        if(district==='coastal')assert.equal(row,[8,8,48,48,16,16,48,48][i])
      }
      assert.deepEqual([...cols],columns)
    }
  }
})

function onStreet(data,[x,y,z]){
  for(let i=0;i<data.length;i+=STRIDE){
    if(Math.abs(x-data[i])+Math.abs(y-data[i+1])+Math.abs(z-data[i+2])<.001)return true
  }
  return false
}

const streets=[
  ['cold',[181222,-62493],'p0/434/-150/b1r7x6u0~',['aababa/lot3-2','aababbaa/lot1-3']],
  ['inland',[-93914,25911],'p1/-766/211/bge7bpx~aba/',['lot3-6','lot3-4','lot3-5']]
]
for(const [town,key,prefix,lots] of streets)test(town+' street projections match both ground and flight surveys',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.12})
  const block=new Land(world).generate(...key,0)
  const box=centerBox(add(block.origin,[64,64]),207)
  const seen=new Map()
  for(const z of [14,16,19]){
    const fs=streetFeatures(world,box,z),roles=tenantIndex(fs)
    for(const lot of lots){
      const id=prefix+lot,f=fs.find(g=>g.id===id)
      const a=architecture(world,f),{height,levels}=massing(f)
      const room=block.rooms.find(r=>r.id===id)
      const plan=cityRoof(f,centroid(f.p),a,levels)
      const venue=overviewVenue(f,plan,roles.get(id),a,world.s,z===16)
      const points=outline(f,a,room.y,height,levels,block.origin,fs,plan,venue)
      if(lot==='lot3-5'){
        assert.equal(room.venue,'bookshop')
        assert(venue)
        assert.equal(points.length,0)
      }else{
        assert(points.length>0&&points.length<=20)
        assert(points.every(p=>onStreet(block.base.data,p)),id)
      }
      if(seen.has(id))assert.deepEqual(points,seen.get(id))
      seen.set(id,points)
    }
  }
})

test('the beauty shop in a courtyard house retains its awning across survey zooms',()=>{
  const world=new World('Elsewhere',{cacheScale:.064})
  const block=new Land(world).generate(-89305,55101,0)
  const id='p1/-728/449/b1k3ym8e~baabaa/lot1-6'
  const room=block.rooms.find(r=>r.id===id),box=centerBox(add(block.origin,[64,64]),168)
  assert(room.store)
  let previous
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom),f=fs.find(g=>g.id===id)
    const a=architecture(world,f),{height,levels}=massing(f),plan=cityRoof(f,centroid(f.p),a,levels)
    assert.equal(f.tags.building,'house')
    assert.equal(tenantIndex(fs).get(id),'beauty')
    const points=outline(f,a,room.y,height,levels,block.origin,fs,plan)
    assert.equal(points.filter(p=>p[1]<room.y+height/levels).length,4)
    assert(points.every(p=>p[1]<=room.top&&onStreet(block.base.data,p)))
    if(previous)assert.deepEqual(points,previous)
    previous=points
  }
})

function crown(accent){
  const origin=accent.p,top=781.2
  const tile={base:new Batch(origin),near:new Batch(origin)},points=[],indices=[]
  raisedRoof(tile,accent,top)
  distantRoof(accent,top,origin,(...p)=>points.push(p)-1,indices)
  assert(indices.length&&indices.every(i=>i>=0&&i<points.length))
  const {data}=tile.base.bake()
  assert(points.every(p=>p.every(Number.isFinite)&&onStreet(data,p)))
  assert.equal(Math.max(...points.map(p=>p[1])),top+accent.bands.at(-1)[0])
  return {points,indices}
}

test('the encircling rim and upper lip survive on every low office hood',()=>{
  const p=[181222.78,-62493.33]
  for(const sides of [4,6,8,12,16])for(let i=0;i<4;i++){
    const a={seed:i<<9,variant:i,trim:0xecd9a2,ink:0x5a4128}
    const accent=officeHood(a,p,[1,0],6,sides,1.36,1.12,6)
    const {points,indices}=crown(accent)
    const full=crown({...accent,outline:undefined})
    assert(points.length<=sides*6&&indices.length<full.indices.length*.65)
    for(const dim of [0,1,2])for(const sign of [1,-1]){
      const bound=ps=>Math.max(...ps.map(v=>v[dim]*sign))
      assert(Math.abs(bound(points)-bound(full.points))<1e-6)
    }
  }
})

test('summer rooms leave a clear opening where the wind shaft has crossed baffles',()=>{
  const f=polygon('court',[[0,0],[18,0],[18,11],[0,11]],{building:'house'})
  for(const [seed,feature] of [[0,'barjeel'],[256,'summerRoom']]){
    const a={seed,city:{hot:true},quarter:{district:'courts'},block:61,c:0xdfbc95,trim:0xfaeacd,ink:0x513329}
    const accent=courtyardRoof(f,a,{},3)
    assert.equal(accent.feature,feature)
    const {points,indices}=crown(accent)
    assert(points.length<=16&&indices.length<=26*3)
    const sill=781.2+accent.bands[2][0],beam=781.2+accent.bands[3][0]
    let faces=0
    for(let j=0;j<indices.length;j+=3){
      const tri=indices.slice(j,j+3).map(i=>points[i])
      if(!tri.some(p=>p[1]===sill)||!tri.some(p=>p[1]===beam))continue
      const x=tri.map(p=>p[0])
      assert.equal(Math.min(...x)<0&&Math.max(...x)>0,feature==='barjeel')
      faces++
    }
    assert.equal(faces,4)
  }
})
