import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,centroid,dir,dot,normal,polygon,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {roofPlan} from '../src/roofline.js'
import {cityRoof} from '../src/city-roofs.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {eaveSection,stoneEaves} from '../src/arabian-stone-eaves.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[390584.183,-4514847.227],top=128.417
const home={trim:0xece1cc,ink:0x44362b,city:{mountain:true},seed:1326,block:505}
function wing(shape,hand,angle,offset=false){
  const u=dir(angle),v=normal(u)
  const coords=offset?[[0,0],[9,0],[9,4],[14,4],[14,13],[0,13]]:[[0,0],[14,0],[14,9],[0,9]]
  return polygon('wing',coords.map(([x,z])=>add(add(origin,u,x),v,z*hand)),
    {building:'house','roof:height':'3.82','roof:shape':shape})
}

test('the stepped shoulders bear on real ledges and clear the gable rafters and gutter in both windings',()=>{
  for(const shape of ['gabled','hipped','skillion','saltbox'])for(const hand of [1,-1]){
    const f=wing(shape,hand,.719),roof=roofPlan(f)
    for(const i of [0,1,3]){
      const w={...outsideWall(f,i,1),roof,top}
      const section=eaveSection(w,f)
      assert(section)
      const draw=(M)=>{
        const t={base:new M(origin),near:new M(origin)}
        const face=(p,q,y,h,c)=>t.base.wall(p,q,y,h-y,c,T.ashlar)
        stoneEaves(home,w,f,face,t)
        return t
      }
      const t=draw(Batch),layout=draw(BatchLayout),start=sub(w.q(0),origin)
      let bearing=0,peak=0
      for(const layer of ['base','near']){
        const {data,indices}=t[layer].bake()
        assert.equal(layout[layer].n,t[layer].n)
        assert(indices.every(i=>i>=0&&i<t[layer].n)&&data.every(Number.isFinite))
        for(let k=0;k<data.length;k+=STRIDE){
          const v=sub([data[k],data[k+2]],start),x=dot(v,w.u),z=dot(v,w.out),y=data[k+1]-top
          assert(x>.255&&x<w.len-.255&&z>=-.0001&&z<.318)
          assert(y>=-.173&&y<roof.rise)
          if(y>.04)assert(z>.146)
          if(z<.001&&y<-.17)bearing++
          if([T.fret,T.arch].includes(data[k+8]))assert(data[k+7]>=0&&data[k+7]<=1)
          peak=Math.max(peak,y)
        }
      }
      assert(bearing>=2&&peak>.1)
      if(shape==='saltbox'&&!i)assert(peak<roof.rise*(.29+.13*roof.shell.variation)-.168)
      const faces=[]
      stoneEaves(home,w,f,(...args)=>faces.push(args))
      assert(faces.length>=2&&faces.length<=10)
      assert(Math.abs(Math.max(...faces.map(q=>q[3]))-top-peak)<.0001)
      assert(!eaveSection({...w,gap:.627},f))
      assert(!eaveSection({...w,roof:{...roof,reservation:{}}},f))
    }
  }
})

test('a narrow street omits both side returns even when the two alleys are clear',()=>{
  const f=polygon('house',[[0,0],[14,0],[14,9],[0,9]],{building:'house','roof:shape':'gabled'})
  const roof=roofPlan(f)
  for(const d of [.64,.872,.874,1.04]){
    const blocks=[polygon('opposite',[[1,-9],[13,-9],[13,-d],[1,-d]],f.tags)]
    const street=outsideWall(f,0,1,blocks)
    for(const index of [1,3]){
      const wall={...outsideWall(f,index,1,blocks),roof,top}
      assert(wall.gap>2)
      assert.equal(!!eaveSection(wall,f,blocks),d>.873)
      assert.equal(!!eaveSection({...wall,streetGap:street.gap},f),d>.873)
    }
    const a={...home,quarter:{region:'ar',district:'hillside',form:'terrace'}}
    const points=[]
    districtOutline(f,a,0,3.24,1,[0,0],(...p)=>points.push(p)-1,[],blocks)
    assert.equal(points.length>0,d>.873)
  }
})

test('a low street wing remains distinct from the taller inner slope',()=>{
  for(const hand of [1,-1]){
    const f=wing('hipped',hand,2.477,true),roof=roofPlan(f)
    const wall={...outsideWall(f,0,1),roof,top}
    const {h,l,r}=eaveSection(wall,f)
    assert(h<roof.parts[1].rise&&roof.parts[1].rise<roof.rise)
    assert(l>0&&r<9)
    assert(!eaveSection({...outsideWall(f,2,1),roof,top},f))
  }
})

const sites=[
  ['Salt-1XQQGTC',-55391,194694,'p1/-452/1587/',[
    'bd6ljqz~aab/lot11-0','bvhqgim~bba/lot4-0','bvhqgim~bba/lot5-5'
  ]],
  ['Halcyon',-143856,147644,'p0/-345/354/',[
    'bp2qkge~aaaaba/lot0-14','bp2qkge~aaaaba/lot0-13','bp2qkge~aaabaa/lot4-8','bp2qkge~aaabaa/lot4-9'
  ]]
]

for(const [seed,i,j,town,lots] of sites)test(seed+' keeps each measured pitch behind its stone street frontage',()=>{
  const world=new World(seed,{cacheScale:.064}),land=new Land(world)
  const b=land.generate(i,j,0,'explore'),{data}=b.base
  const box=centerBox(add(b.origin,[64,64]),168),seen=new Map()
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom)
    for(const lot of lots){
      const id=town+lot,f=fs.find(g=>g.id===id),room=b.rooms.find(r=>r.id===id)
      const {height,levels}=massing(f),p=centroid(f.p),a=architecture(world,f,p)
      const roof=cityRoof(f,p,a,levels),original=roofPlan(f,p)
      assert.equal(room.roof.shape,f.tags['roof:shape'])
      assert.equal(roof.rise,original.rise)
      assert.deepEqual(roof.parts,original.parts)
      if(room.roof.shape==='gabled')assert.equal(roof.finish.gable,a.c)
      const points=[],indices=[]
      districtOutline(f,a,room.y,height,levels,b.origin,(...p)=>points.push(p)-1,indices,fs,roof)
      assert(indices.every(k=>k>=0&&k<points.length))
      if(zoom===16){
        const implicit=[]
        districtOutline(f,a,room.y,height,levels,b.origin,(...p)=>implicit.push(p)-1,[],fs)
        assert.deepEqual(implicit,points)
      }
      const peak=Math.max(...points.map(p=>p[1]))-room.top
      assert(peak>.35&&peak<roof.rise&&points.length<=80)
      if(seen.has(id))assert.deepEqual(points,seen.get(id))
      else for(const [x,y,z] of points){
        let found=false
        for(let k=0;k<data.length;k+=STRIDE){
          if(Math.abs(x-data[k])+Math.abs(y-data[k+1])+Math.abs(z-data[k+2])<.001){found=true;break}
        }
        assert(found,id+' missing an upper corner '+[x,y,z])
      }
      seen.set(id,points)
    }
  }
  assertNearReplay(land,i,j,b.near)
})
