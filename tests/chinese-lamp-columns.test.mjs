import assert from 'node:assert/strict'
import test from 'node:test'
import {isDeepStrictEqual} from 'node:util'
import {World} from '../Elsewhere/src/world.js'
import {chineseColumn} from '../src/chinese-lamp-columns.js'
import {add,dir,dot,segDist2,width} from '../src/geo.js'
import {socket} from '../src/lamp-impact.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {roadDistrict,streetFixtures} from '../src/street-fixtures.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const seed='Salt-1XQQGTC'
const p=[3727597.035724273,-4976862.468743263],u=dir(.893)
const road='p0/70/-93/spine/6/lamp/1/32'

test('a Chinese road lends its fittings to an unassigned verge and yields to local addresses',()=>{
  const tile={world:new World(seed,{cacheScale:.06})}
  const district=roadDistrict(tile,road,p)
  assert.equal(district.lang,'zh')
  assert.equal(district.chinese,'avenue')
  assert.equal(streetFixtures(tile,district).column,chineseColumn)
  assert.equal(streetFixtures(tile),undefined)
  assert.equal(roadDistrict(tile,'country/road/14',p),null)
  assert.equal(roadDistrict(tile,'p0/0/0/spine/1',p),null)
  tile.district={lang:'ru'}
  assert.equal(roadDistrict(tile,road,p),tile.district)
  assert.notEqual(streetFixtures(tile).column,chineseColumn)
})

test('the folded sleeve, access panel and upper collar fit the moving part of the post',()=>{
  const palettes=new Set(),y=31.864,h=5.432
  for(const chinese of ['avenue','wharf','lane']){
    const make=Type=>{
      const tile={base:new Type(p),near:new Type(p)}
      chineseColumn(tile,p,u,y,h,{chinese})
      return tile
    }
    const t=make(Batch),layout=make(BatchLayout),coats=new Set()
    let low=Infinity,high=-Infinity,door=false
    for(const k of ['base','near']){
      const {data,indices}=t[k].bake()
      assert.equal(data.length,layout[k].n*STRIDE)
      assert.equal(indices.length,layout[k].indices.length)
      assert.ok(indices.every(i=>i<t[k].n)&&data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        const local=[data[i],data[i+2]],z=data[i+1]-y
        low=Math.min(low,z)
        high=Math.max(high,z)
        assert.ok(Math.hypot(...local)<(z<.35?.16:.12))
        assert.notEqual(data[i+8],T.light)
        if(k==='base'){
          assert.ok(dot(local,[data[i+3],data[i+5]])>0)
          coats.add(data[i+9])
        }else if(z<1){
          assert.ok(dot(local,u)>.108&&dot([data[i+3],data[i+5]],u)>.999)
          door=true
        }
      }
    }
    assert.ok(door&&Math.abs(low-socket)<.00001&&Math.abs(high-h)<.00001)
    palettes.add([...coats].join(','))
  }
  assert.equal(palettes.size,3)
})

test('Gaowan approach lights and masts serve both bare verges and occupied driveways without assigning a town',()=>{
  const land=new Land(new World(seed,{cacheScale:.07}))
  for(const [x,z,live,masts,count,kind,labels] of [
    [29119,-38880,2,4,7],
    [29121,-38881,2,4,4],
    [29122,-38882,2,0,3,'depot',4],
    [29120,-38880,0,4,3,'homes',5]
  ]){
    const d=land.generate(x,z,0,'explore'),posts=d.solids.filter(s=>s.lamp)
    const poles=d.solids.filter(s=>s.r===.135&&s.h===8)
    const yard=d.features.find(f=>f.fringe?.part==='yard')
    if(kind){
      // Local occupants supply a language without claiming a town address.
      assert.equal(yard.fringe.kind,kind)
      assert.ok(d.spawns.some(s=>s.id.startsWith(yard.id+'/')))
      assert.deepEqual(d.census,{language:'zh'})
      assert.equal(d.labels.length,labels)
      for(const label of d.labels)assert.match(label.text,/\p{Script=Han}/u)
      const lane=d.features.find(f=>f.id===yard.id+'/lane')
      for(const s of [...posts,...poles])
        assert.ok(segDist2(s.a,...lane.p)>(width(lane.tags)/2+s.r)**2)
    }else{
      assert.equal(yard,undefined)
      assert.equal(d.census,undefined)
      assert.equal(d.labels.length,0)
    }
    assert.equal(d.lights.length,live)
    assert.equal(posts.length,count)
    assert.equal(poles.length,masts)
    const a=d.base.data
    if(masts)assert.ok(a.some((v,i)=>i%STRIDE===8&&v===T.ceramic))
    for(const s of posts){
      const {base,n,source,u}=s.lamp
      assert.equal(s.r,.12)
      let panel=0,lens=false
      for(let i=base*STRIDE;i<(base+n)*STRIDE;i+=STRIDE){
        if(a[i+8]===T.photovoltaic){
          assert.ok(a[i+4]>.95&&a[i+1]>s.y+s.h+.45)
          panel++
        }
        if(a[i+8]===T.light)lens=true
      }
      assert.equal(panel,4)
      assert.equal(lens,!!source)
      if(source){
        assert.deepEqual(source,{p:add(s.a,u,1.21),y:s.y+s.h+.07,kind:'lamp'})
        assert.ok(d.lights.includes(source))
      }
    }
    assert.ok(isDeepStrictEqual(land.generate(x,z,0,'explore','coarse').base,d.base),'coarse mesh changed')
    assertNearReplay(land,x,z,d.near)
  }
})
