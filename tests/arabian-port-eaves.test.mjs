import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,centroid,dir,dot,normal,polygon,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {roofPlan} from '../src/roofline.js'
import {cityRoof} from '../src/city-roofs.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {portEaves} from '../src/arabian-port-eaves.js'
import {eaveSection} from '../src/arabian-stone-eaves.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[-4352489.255,313267.408],top=126.333
const seat={l:1.35,r:6.5,d:1.117,wood:0x523823}
const finish={trim:0xf3e7ce,seed:754,block:209,city:{port:true}}
const fixture=M=>({base:new M(origin),near:new M(origin)})

test('the hood drips outwards, carried by an existing seat or a short cottage cornice',()=>{
  for(const hand of [-1,1])for(const frozen of [true,false])for(const seats of [[],[seat]]){
    const u=dir(.337),v=normal(u)
    const ps=[[0,0],[13,0],[13,8],[0,8]].map(([x,z])=>add(add(origin,u,x),v,z*hand))
    const f=polygon('coast',ps,{building:'house','roof:shape':'half-hipped'})
    const w={...outsideWall(f,0,seats.length?2:1),roof:roofPlan(f),top}
    const a={...finish,city:{...finish.city,frozen}}
    const mesh=fixture(Batch),layout=fixture(BatchLayout)
    for(const tile of [mesh,layout])portEaves(a,w,f,seats,seat.wood,tile)
    const lid=[],skin=frozen?T.louver:T.screen
    let screens=0
    for(const layer of ['base','near']){
      const {data,indices}=mesh[layer].bake()
      assert.equal(layout[layer].n,mesh[layer].n)
      assert(indices.every(k=>k>=0&&k<mesh[layer].n)&&data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        const p=[data[i],data[i+2]],x=dot(p,w.u),d=dot(p,w.out),y=data[i+1]-top
        assert(x>.14&&x<w.len-.14&&d>.147&&d<w.gap-.14)
        assert(y>=-.023&&y<w.roof.rise)
        if(data[i+8]===T.fret)assert(data[i+7]>=0&&data[i+7]<=1)
        if(data[i+8]===skin){
          screens++
          if(seats.length)assert(x>seat.l&&x<seat.r&&d<seat.d)
          else assert(d<.329)
        }
        if(data[i+8]===T.boards&&data[i+4]>.96){
          lid.push([d,y])
          if(seats.length)assert(x>seat.l-.1035&&x<seat.r+.1035&&d<seat.d+.104)
          else assert(d<w.gap*.45)
        }
      }
    }
    assert(screens>=4&&lid.length>=4)
    lid.sort((a,b)=>a[0]-b[0])
    const [[x0,y0]]=lid,[x1,y1]=lid.at(-1)
    assert(Math.abs((y0-y1)/(x1-x0)-(frozen?.119:.057))<.0001)
    const narrow=fixture(Batch)
    portEaves(a,{...w,gap:.729},f,seats,seat.wood,narrow)
    assert.equal(narrow.base.n+narrow.near.n,0)
  }
})

const sites=[
  ['Halcyon',-95376,-163909,'p1/-777/-1336/',[
    'b13nbgpa~bbbaba/lot0-5','b13nbgpa~aaabaa/lot0-1','b13nbgpa~aaabaa/lot0-0'
  ]],
  ['Salt-1XQQGTC',-83087,10404,'p1/-677/85/',[
    'b1pulcfy~aabb/lot9-3','b1pulcfy~aabb/lot9-4','bh8x1s7~bab/lot0-2'
  ]]
]

for(const [seed,i,j,town,lots] of sites)test(seed+' carries the coastal profile across gables, hips and short wings',()=>{
  const world=new World(seed,{cacheScale:.064}),land=new Land(world)
  const b=land.generate(i,j,0,'explore'),{data}=b.base
  const box=centerBox(add(b.origin,[64,64]),163),seen=new Map()
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom)
    for(const suffix of lots){
      const id=town+suffix,f=fs.find(f=>f.id===id),room=b.rooms.find(r=>r.id===id)
      const {height,levels}=massing(f),a=architecture(world,f),roof=cityRoof(f,centroid(f.p),a,levels)
      const points=[],indices=[],wall={...outsideWall(f,0,levels,fs),roof}
      districtOutline(f,a,room.y,height,levels,b.origin,(...p)=>points.push(p)-1,indices,fs,roof)
      assert(roof.rise&&room.roof.shape===f.tags['roof:shape'])
      const section=eaveSection(wall,f),peak=Math.max(...points.map(p=>p[1]))-room.top
      const front=points.filter(([x,,z])=>{
        const v=sub(add(b.origin,[x,z]),wall.q(0)),along=dot(v,wall.u)
        return dot(v,wall.out)>.1&&along>0&&along<wall.len
      })
      // A short street wing can stand in front of a higher rear roof.
      const facing=Math.max(...front.map(p=>p[1]))-room.top
      assert(facing>.4&&facing<=section.h+.001)
      assert(peak<roof.rise&&points.length<=64)
      assert(points.every(p=>p[4]===78&&!p[5]||p[4]===6&&Number.isInteger(p[5])))
      assert.equal(points.some(p=>p[5]),levels>1)
      assert(indices.every(k=>k>=0&&k<points.length))
      let cap=false
      for(let k=0;k<indices.length;k+=3){
        const row=indices.slice(k,k+3).map(i=>points[i])
        if(row.every(p=>p[1]>room.top+.26)&&new Set(row.map(([x,,z])=>x+','+z)).size===3)cap=true
      }
      assert(cap,id+' missing the raised hood')
      if(seen.has(id))assert.deepEqual(points,seen.get(id))
      else for(const [x,y,z] of points){
        let found=false
        for(let k=0;k<data.length;k+=STRIDE){
          if(Math.abs(x-data[k])+Math.abs(y-data[k+1])+Math.abs(z-data[k+2])<.001){found=true;break}
        }
        assert(found,id+' missing a coastal skyline corner '+[x,y,z])
      }
      seen.set(id,points)
    }
  }
  assertNearReplay(land,i,j,b.near)
})
