import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {LabelAtlas,signHeight,signWidth} from '../src/label-atlas.js'
import {languages} from '../Elsewhere/src/languages.js'
import {roofPlan} from '../src/roofline.js'
import {cityRoof,raisedRoof,distantRoof} from '../src/city-roofs.js'
import {localTenant,storeType} from '../src/regional-signs.js'
import {planting} from '../src/planting.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {cityAt,architecture,districts,massing} from '../src/regions.js'
import {dressWall,regionalWindow} from '../src/regional-trim.js'
import {centerBox,centroid,roofHeight} from '../src/geo.js'

const locations={
  panel:'p0/74/-25',stone:'p0/0/0',lantern:'p0/70/-93',gallery:'p1/871/91',
  glass:'p0/-2/-124',tile:'p0/-102/16',court:'p1/-7/-423',veranda:'p0/65/-189',
  timber:'p0/42/8',brick:'p0/7/22'
}
const world=new World('Salt-1XQQGTC')
const town=id=>site(world,...id.slice(1).split('/').map(Number))

test('each city keeps its own architectural family at every address and streaming distance',()=>{
  assert.deepEqual(Object.keys(locations).sort(),Object.keys(districts).sort())
  for(const [family,id] of Object.entries(locations)){
    const {p,name}=town(id),district=cityAt(world,id,p)
    assert.equal(district.name,name)
    assert.equal(district.family,family,name)
    const buildings=world.query(centerBox(p,91),19).filter(f=>f.tags.building)
    const styles=buildings.map(f=>architecture(world,f)).filter(Boolean)
    assert.ok(styles.length>=8,name+' has '+styles.length)
    for(const a of styles)assert.equal(a.city,district,name)
    const edge=[p[0]+1933,p[1]-2103],foreign=new World('Salt-1XQQGTC')
    assert.deepEqual(cityAt(foreign,id+'/block/lot99-1',edge),district)
  }
})

// Measure actual geometry with a fixed footprint, height, storey count and bay grid.
// Ignore all UVs, material IDs, colour, labels, normals and per-vertex masks.
// Round all coordinates to the nearest 5 cm.
function signature(mesh,buffer){
  const n=mesh.n*3
  assert.ok(n<=buffer.length)
  for(let i=0,k=0;i<mesh.n*STRIDE;i+=STRIDE){
    for(let d=0;d<3;d++){
      const value=mesh.data[i+d]
      if(!Number.isFinite(value))throw new Error('invalid vertex')
      buffer[k++]=Math.round(value*20)
    }
  }
  return createHash('sha256').update(buffer.subarray(0,n)).digest('hex')
}
function facadeCount(family,id,count){
  const {p}=town(id)
  const base=new Batch(),near=new Batch()
  const t={base,near,blocks:[],lights:[]}
  const buffer=new Int16Array(36000)
  const w={q:(x,d=0)=>[x,d],u:[1,0],out:[0,1],flip:1,
    front:true,home:true,len:12,cols:4,dy:3.12,levels:4,
    mid:6,dw:1.42,y:0,top:12.48,store:false,facing:1,pitched:false}
  const far=new Set(),all=new Set()
  for(let i=0;i<count;i++){
    const f={id:id+'/block/lot'+Math.floor(i/21)+'-'+i%21,tags:{building:'apartments'}}
    const a=architecture(world,f,p)
    assert.equal(a.family,family)
    base.n=near.n=0
    base.indices.length=near.indices.length=0
    dressWall(t,f,a,w)
    for(let l=0;l<4;l++)for(let k=0;k<4;k++){
      if(!l&&(k===1||k===2))continue
      regionalWindow(t,a,w,k,k*3+1.5,1.43,1.70,l*3.12+.81,l)
    }
    const key=signature(base,buffer)
    far.add(key)
    all.add(key+signature(near,buffer))
  }
  return [far.size,all.size]
}

test('each district generates hundreds of distinct meshes, even with fixed floor plans',t=>{
  for(const [family,id] of Object.entries(locations)){
    const [far,all]=facadeCount(family,id,1024)
    t.diagnostic(family+' · '+far+' base, '+all+' close')
    assert.ok(far>=600&&all>=800,family)
  }
})

test('themed streets respect Elsewhere parcels, levels, materials and roof geometry',t=>{
  const mapped={brick:T.brick,stone:T.ashlar,wood:T.siding,concrete:T.slab,plaster:T.plaster,metal:T.rust}
  let count=0,reskinned=0,walls=0,roofs=0
  for(const [family,id] of Object.entries(locations)){
    for(const f of world.query(centerBox(town(id).p,165),19)){
      if(f.kind!=='area'||!f.tags.building)continue
      count++
      const source=JSON.stringify(f)
      const p=centroid(f.p),tags=f.tags,base=roofPlan(f,p),a=architecture(world,f,p)
      const {height,levels,dy}=massing(f)
      const plan=cityRoof(f,p,a,levels)
      assert.equal(JSON.stringify(f),source,f.id)
      assert.equal(plan.rise,base.rise,f.id)
      assert.deepEqual(plan.ps,base.ps,f.id)
      assert.deepEqual(plan.parts?.map(x=>x.rise),base.parts?.map(x=>x.rise),f.id)
      assert.equal(height,Math.max(3.12,roofHeight(tags)))
      if(tags['building:levels'])assert.equal(levels,+tags['building:levels'],f.id)
      assert.equal(dy,height/levels)
      if(!a)continue
      reskinned++
      assert.equal(a.family,family)
      const material=tags['building:material']
      if(material){
        walls++
        const expected=material==='concrete'&&family==='panel'?T.precast:mapped[material]
        assert.equal(a.tex,expected,f.id+' '+material)
      }
      if(tags['roof:material']){
        roofs++
        assert.equal(plan.colour,base.colour)
        assert.equal(plan.skin,undefined)
      }
    }
  }
  t.diagnostic(count+' buildings, '+reskinned+' regional, '+walls+' mapped walls, '+roofs+' mapped roofs')
  assert.ok(reskinned>=1500&&walls>=850&&roofs>=850)
})

function roofLot(family,building,levels){
  const id=locations[family],c=town(id).p
  const p=[[-12,-9],[12,-9],[12,9],[-12,9]].map(([x,y])=>[c[0]+x,c[1]+y])
  const tags={building,'building:levels':String(levels),'roof:shape':'flat',height:'25.5'}
  const f={p,tags,id:id+'/office/lot4'}
  return {f,c,a:architecture(world,f,c)}
}

test('clock faces and office crowns share a silhouette at street and atlas distances',()=>{
  for(const family of ['glass','tile']){
    const clock=family==='tile'
    const {f,c,a}=roofLot(family,clock?'school':'commercial',6)
    assert.deepEqual(massing(f),{height:25.5,dy:4.25,levels:6})
    assert.equal(architecture(world,{...f,tags:{building:'church'}}),null)
    for(const crown of clock?[1]:[0,1,2,3,4,5,6,7]){
      const style={...a,pattern:{...a.pattern,crown}}
      const {accent}=cityRoof(f,c,style,6)
      assert.ok(accent)
      assert.equal(cityRoof({...f,holes:[f.p]},c,style,6).accent,undefined)
      const top=25.5,tile={base:new Batch(c),near:new Batch(c)}
      raisedRoof(tile,accent,top)
      const vertices=[],indices=[]
      distantRoof(accent,top,c,(x,y,z)=>vertices.push([x,y,z])-1,indices)
      assert.ok(indices.length>12&&indices.every(i=>i>=0&&i<vertices.length))
      const near=new Set(),key=(x,y,z)=>[x,y,z].map(k=>Math.round(k*100)).join(',')
      let clocks=0
      for(const m of [tile.base,tile.near]){
        assert.ok(m.data.subarray(0,m.n*STRIDE).every(Number.isFinite))
        for(let j=0;j<m.n*STRIDE;j+=STRIDE){
          near.add(key(m.data[j],m.data[j+1],m.data[j+2]))
          if(m.data[j+8]===T.clock)clocks++
        }
      }
      assert.equal(clocks,clock?16:0)
      const body=accent.feature==='mast'?vertices.slice(0,-5):vertices
      for(const [x,y,z] of body){
        assert.ok(Math.abs(x)<=12&&Math.abs(z)<=9&&y>=top,'outside parcel')
        assert.ok(near.has(key(x,y,z)),family+' '+crown+' '+key(x,y,z))
      }
    }
  }
})

test('recurring shop names match the local language and preserve authored shop names',()=>{
  const a=roofLot('lantern','retail',2).a
  // Elsewhere has separate English naming regions with one shared language code.
  const codes=new Set(languages.map(l=>l.code))
  assert.equal(codes.size,16)
  for(const lang of codes){
    const style={...a,city:{...a.city,lang}}
    const names=new Set()
    for(let i=0;i<8;i++){
      const tenant=localTenant(style,{index:i})
      if(lang==='en')assert.equal(tenant,undefined)
      else{
        assert.ok(tenant?.trim(),lang+' '+i)
        names.add(tenant)
      }
    }
    assert.equal(names.size,lang==='en'?0:8,lang)
    assert.equal(localTenant(style),undefined)
    assert.ok(storeType(lang,'bakery'))
    assert.notEqual(storeType(lang,'bakery'),storeType(lang,'pharmacy'))
  }
})

test('dense sign sheets keep house numbers and two-sided shop labels within the texture',()=>{
  const labels=[],sheet=new LabelAtlas(labels),style={vertical:true,ink:0xb87552}
  const occupied=new Set()
  for(let i=0;i<260;i++){
    const aspect=i%3===0?9:1.46
    const label=sheet.place(String(i),0x262626,aspect,style)
    assert.ok(label)
    assert.equal(sheet.place(String(i),0x262626,aspect,{...style}),label)
    assert.ok(label.x+label.span<=signWidth&&label.y+signHeight<=2048)
    for(let x=label.x;x<label.x+label.span;x+=signHeight){
      const k=x+label.y*signWidth
      assert(!occupied.has(k))
      occupied.add(k)
    }
  }
  assert.equal(labels.length,260)
  assert.notEqual(sheet.place('3',0x262626,9,{...style,vertical:false}),labels[3])
  for(let i=0;i<400;i++)sheet.place('wide'+i,0,8)
  assert.equal(sheet.place('too wide',0,8),undefined)
  assert.equal(sheet.place('3',0x262626,9,style),labels[3])
})

test('planting respects climate and stays fixed when a district reloads',()=>{
  const hot={biome:'desert',temperature:.79}
  const cold={biome:'taiga',temperature:.2}
  for(let i=0;i<96;i++){
    const p=[-109788.3+i,91838.55]
    const palm=planting(hot,{family:'court',arid:true},p,1356,'garden')
    assert.ok(['date','umbrella'].includes(palm))
    assert.equal(planting(hot,{family:'court',arid:true},[...p],1356,'garden'),palm)
    assert.equal(planting(cold,{family:'glass'},p,1356,'garden'),'pine')
  }
})
