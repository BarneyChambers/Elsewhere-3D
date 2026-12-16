import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {formationSample,formationModels} from '../Elsewhere/src/landforms.js'
import {formPoint} from '../Elsewhere/src/landform-math.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {inspect} from '../src/inspection.js'
import {GRID,tile,HALF} from '../src/geo.js'
import {mats,groundInk} from '../src/ground.js'
import {paintFormations,formationCover,formationTone} from '../src/geomorphology.js'
import {formationCards} from '../tools/formation-guide.mjs'
import {sectionArt} from '../src/formation-cards.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'
const w=new World('Halcyon')
const land=new Land(w)
const catalogue=formationCards('structure')
const cards=catalogue.filter(c=>c.family==='tectonic')
test('all structural controls have real survey cards, marker beds and source records',()=>{
  assert.ok(cards.length>=20)
  for(const card of cards){
    const s=w.formation(card.id)
    assert.ok(s.structure&&formationModels[s.model].engine==='structure')
    assert.ok(card.cross)
    assert.ok(sectionArt(card).includes('data-geology'))
    const t=inspect(w,s.p).formation
    assert.equal(t.material,w.terrainAt(...s.p).material)
    assert.ok(t.facts.some(([key])=>key==='Marker bed'))
  }
})

test('the arch shares its host with aligned outcrops, native patches and ledges outside the passage',()=>{
  const s=w.formationAt(-294350,115149)
  assert.ok(s.host?.fins.length>=6)
  let native=0,ridges=0,gaps=0
  for(let x=-46;x<=46;x++)for(let j=-35;j<=35;j++){
    const p=formPoint(s,s.a*x/50,s.b*j/39)
    const q=formationSample(s,...p,s.level)
    if(!q)continue
    const cover=formationCover([s],p)
    if(cover==null)native++
    if(q.unit==='sandstone-fin')ridges++
    if(cover==='passage')gaps++
  }
  assert.ok(native>1000&&ridges>80&&gaps>2&&gaps<500,[native,ridges,gaps].join('/'))
})

test('weathered aprons have continuous exposure and let the native cover through',()=>{
  const s=w.formationAt(-294350,115149)
  // Follow the longitudinal contact from both portals onto the pediment.
  for(const direction of [-1,1]){
    const p=formPoint(s,direction*58,25)
    const mask=new Uint8Array(4*128*128)
    for(let k=0;k<mask.length;k+=4)mask.set([groundInk(mats.leaves),155,128,255],k)
    paintFormations(mask,128,{origin:p,formations:[s]},mats)
    let partial=0
    for(let j=0;j<128;j++)for(let i=0;i<128;i++){
      const k=4*(i+j*128)
      if(mask[k+3]===0){
        if(mask[k+2]>8&&mask[k+2]<235)partial++
        assert.equal(mask[k]>>3,mats.leaves)
      }
      if(mask[k+3]===1&&mask[k+2]===247){
        for(const offset of [4,-4,512,-512]){
          const target=k+offset
          if(i>0&&j>0&&i<127&&j<127&&mask[target+3]===0)
            assert.ok(mask[target+2]>=220,'abrupt change to '+mask[target+2]+' at '+[i,j])
        }
      }
    }
    assert.ok(partial>800)
  }
})

const gridHeight=(d,i,j)=>d.heights[i+j*(GRID+1)]
for(const card of cards)test(card.model+' preserves contacts through both meshes and a fresh worker',()=>{
  const s=w.formation(card.id)
  const [i,j]=s.p.map(tile),space=new Space()
  const d=land.generate(i,j,0),left=structuredClone(d,{transfer:transferList(d)})
  const right=land.generate(i+1,j,0)
  assert.ok(left.features.some(f=>f.formation?.id===s.id&&f.formation.part==='site'))
  assert.ok(left.formations.some(t=>t.id===s.id))
  for(let z=0;z<=GRID;z++)assert.equal(gridHeight(left,GRID,z),gridHeight(right,0,z))
  space.add(left)
  space.add(right)
  for(let z=0;z<GRID;z+=6)for(let x=0;x<GRID;x+=6){
    const p=[left.origin[0]-HALF+2*HALF*x/GRID,left.origin[1]-HALF+2*HALF*z/GRID]
    const h=gridHeight(left,x,z)
    assert.ok(Number.isFinite(h)&&Math.abs(h-w.groundAt(...p))<.003)
    assert.equal(space.ground(p),h)
    assert.equal(space.water(p,h),false)
  }
  for(let index=0;index<=96;index+=4){
    const p=formPoint(s,0,.7*s.b*(index/48-1))
    const row=card.rows[index]
    const q=formationSample(s,...p,s.level)
    assert.ok(Math.abs(row[0]-w.groundAt(...p))<.006)
    assert.ok(Math.abs(row[4]-q.marker)<.006&&Math.abs(row[5]-q.fill)<.006)
  }
  space.remove(left.key)
  assert.equal(Boolean(space.get(s.p)),false)
  w.clear()
  const replay=new Land(w).generate(i,j,0,'coarse')
  assert.deepEqual(replay.heights,left.heights)
  assert.deepEqual(replay.formations,left.formations)
})

test('bed pigment and rock fraction retain ground, water, road and shade across mask resolutions',()=>{
  for(const card of cards){
    const s=w.formation(card.id)
    const masks=[128,256].map(res=>{
      const mask=new Uint8Array(res*res*4)
      for(let k=0;k<mask.length;k+=4)mask.set([groundInk(mats.leaves),157,128,255],k)
      mask[0]=groundInk(mats.water)
      mask[8]=groundInk(mats.paving)
      paintFormations(mask,res,{origin:s.p,formations:[s]},mats)
      assert.equal(mask[0],groundInk(mats.water))
      assert.equal(mask[8],groundInk(mats.paving))
      return mask
    })
    let total=0
    for(let j=1;j<128;j+=2)for(let i=1;i<128;i+=2){
      const k=4*(i+j*128),a=4*(2*i+2*j*256)
      for(let c=0;c<4;c++)assert.equal(masks[0][k+c],masks[1][a+c])
      if(masks[0][k+3]<211||masks[0][k+3]===255)continue
      assert.equal(masks[0][k]>>3,mats.leaves)
      assert.equal(masks[0][k+1],157)
      total++
    }
    assert.ok(total>30,s.model)
  }
})

test('weathered slopes and folded contacts agree with flight elevations on both grids',()=>{
  for(const s of [w.formationAt(-294350,115149),w.formation(cards[0].id)]){
    const origin=panoramaOrigin(s.p)
    for(const res of [0,256]){
      const mesh=panorama(land,origin,res)
      let tested=0
      for(let k=0;k<mesh.position.length;k+=3){
        const type=mesh.colour[k/3*4+3]
        if(type<187||type>250)continue
        const x=origin[0]+mesh.position[k],z=origin[1]+mesh.position[k+2]
        const q=formationSample(s,x,z,s.level)
        if(!q||q.roof!=null)continue
        const h=mesh.position[k+1]+(res?0:.65)
        assert.ok(Math.abs(h-w.groundAt(x,z))<.01,[s.model,x,z,h,w.groundAt(x,z)].join(' '))
        tested++
      }
      assert.ok(tested>18,s.model)
    }
  }
})

test('both LODs reconstruct inclined bedding relative to the same surveyed marker',()=>{
  const s=w.formation(cards.find(c=>c.model==='breached-anticline').id)
  const mask=new Uint8Array(4*128*128)
  for(let k=0;k<mask.length;k+=4)mask.set([groundInk(mats.grass),164,128,255],k)
  paintFormations(mask,128,{origin:s.p,formations:[s]},mats)
  let count=0
  for(let i=0;i<128;i+=5)for(let j=0;j<128;j+=4){
    const k=4*(i+j*128)
    const q=formationSample(s,s.p[0]-63.5+i,s.p[1]-63.5+j,s.level)
    if(q.coverage<.02)continue
    const phase=(q.level-q.marker)/s.structure.spacing-q.layer
    const [colour,type]=formationTone(s,q,0x899284)
    const code=(colour>>12&48)|(colour>>6&12)|(colour&3)
    assert.ok(type>=187&&type<=250)
    assert.equal(mask[k]>>3,mats.grass)
    assert.equal(mask[k+1],164)
    assert.ok(Math.abs((mask[k+3]-211+.5)/44-phase)<.012)
    assert.ok(Math.abs((code+.5)/63-phase)<.009)
    count++
  }
  assert.ok(count>600)
})
