import assert from 'node:assert/strict'
import test from 'node:test'
import {basis,centerBox,line,width} from '../src/geo.js'
import {kerbs} from '../src/roadside.js'
import {arabianKerbs} from '../src/arabian-kerbs.js'
import {T} from '../src/mesh.js'

const coastal={lang:'ar',port:true}
const tags={highway:'tertiary',surface:'asphalt',sidewalk:'both',maxspeed:'50'}
const street=line('Ridge Road',[[-120,0],[230,0]],tags)
function run(district,x=0,road=street){
  const box=centerBox([x,0],64),half=width(road.tags)*.5
  const fronts=[],backs=[],drains=[],limits=[],u=[1,0]
  let quads=0
  const near={
    drape(){},
    quad(a,b,c,d,colour,skin){
      quads++
      if(skin===T.concrete)limits.push([a,b,c,d])
      if(a[1]!==d[1]||b[1]!==c[1])return
      const row=Math.abs(a[2])<half?fronts:backs
      row.push({a,b,colour,skin,span:Math.abs(a[2]-d[2])})
    }
  }
  const tile={box,district,fs:[road],near,seed:47,owns:([x])=>x>=box[0]&&x<box[2],
    // The bank rises off the edge of either sector's graded road grid.
    h:([x])=>x<box[0]||x>box[2]?.1:0,debris:{drain:(...args)=>drains.push(args)}}
  kerbs(tile,road,u,basis(road.p[0],u),box[0]+120,box[2]+120,350,1)
  return {fronts,backs,drains,limits,quads}
}

test('the washed nosing keeps the town kerb envelope, dropped ends, joints and drainage over a seam',()=>{
  const all=[]
  for(const x of [0,128]){
    const ordinary=run(undefined,x),local=run(coastal,x)
    assert(ordinary.drains.length&&ordinary.fronts.length>100)
    assert.deepEqual(local.drains,ordinary.drains)
    assert.deepEqual(local.limits,ordinary.limits)
    assert.equal(local.fronts.length,ordinary.fronts.length)
    assert.equal(local.backs.length,local.fronts.length)
    assert.equal(local.quads,ordinary.quads+local.fronts.length)
    assert(local.fronts.every(r=>Math.abs(r.span-.177)<1e-6))
    assert(local.backs.every(r=>r.skin===T.slab&&Math.abs(r.span-.065)<1e-6))
    all.push(...local.fronts)
  }
  assert(all.some(({a,b})=>a[1]===.045&&b[1]===.045))
  for(const side of [-1,1]){
    const row=all.filter(r=>Math.sign(r.a[2])===side)
    for(let i=1;i<row.length;i++){
      const prev=row[i-1],next=row[i]
      assert(Math.abs(next.a[0]-prev.b[0]-.012)<1e-6)
      assert.equal(next.a[1],prev.b[1])
      assert.notEqual(next.skin,prev.skin)
      const red=next.colour>>16
      assert(next.skin===T.limewash?red>190:red<90)
    }
  }
})

test('courses count omitted pitches at a bend, with fewer headers along residential roads',()=>{
  const bend=line('Bend',[[-15,0],[0,0],[6,8]],tags)
  const tones=new Set()
  for(const city of [coastal,{lang:'ar',mountain:true},{lang:'ar'}]){
    const profile=arabianKerbs(bend,2,city,1.74),faces=[]
    for(const i of [0,1])profile(i)((a,b,c,d,colour,skin)=>{
      if(a===-.028)faces.push({colour,skin})
    },1)
    // Nine stone pitches before the bend. The tenth is a light one.
    assert.deepEqual(faces.map(f=>f.skin),[T.limewash,T.slab])
    tones.add(faces[1].colour)
  }
  assert.equal(tones.size,3)
  const local=run(coastal,0,{...street,tags:{...tags,highway:'residential'}})
  assert(local.fronts.length>100)
  assert(Math.abs(local.backs.length-local.fronts.length/4)<2)
  assert(local.fronts.every(r=>r.skin===T.slab))
})

test('rural and other regions, private, service and unwalkable streets keep their original edges',()=>{
  const neutral=run()
  for(const lang of ['ru','zh','en'])assert.deepEqual(run({lang}),neutral)
  for(const override of [{access:'private'},{access:'customers'},{access:'no'},
    {foot:'no'},{foot:'private'},{motorroad:'yes'},{highway:'service'},{bridge:'yes'},{tunnel:'yes'},{sidewalk:'no'}]){
    const f={...street,tags:{...tags,...override}}
    assert.deepEqual(run(coastal,0,f),run(undefined,0,f))
  }
})
