import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry} from 'three'
import {outfits} from '../src/professions.js'
import {designs,uniformPatterns} from '../src/infected-designs.js'
import {heads} from '../src/infected-head.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {garments} from '../src/wardrobe/catalogue.js'
import {clothingKey} from '../src/wardrobe/distributions.js'
import {actorOutfit,basicPalette,basics,gearCut,gearFabric,recoveredGarments,uniformWithGear} from '../src/wardrobe/population.js'
import {costumeRow,costumeTexture,crowdRow,fitCostumes} from '../src/infected-costumes.js'
import {head,trunk} from '../src/injury.js'

// Inspect the actual indexed geometry supplied to the skin shader. Compare
// positions alone, so changes to paint or pattern can never satisfy this.
function columns(lod,joints=new Map(),offsets){
  const g=new BufferGeometry()
  g.setIndex([])
  for(const [name,n] of [['position',3],['normal',3],['rigJoints',4],['uv',2]])
    g.setAttribute(name,new BufferAttribute(new Float32Array(),n))
  const bones=['Head','Hips','Spine','Spine01','Spine02'].map(name=>({name}))
  fitCostumes(g,bones,lod)
  const {rigJoints:j}=g.attributes
  const faces=g.index.array
  assert(faces.length/3<=[236,140,60][lod])
  assert.equal(g.attributes.normal.count,j.count)
  const unique=new Set(faces)
  assert.equal(unique.size,j.count)
  for(let i=0;i<faces.length;i+=3){
    const [a,b,c]=faces.subarray(i,i+3)
    assert.equal(j.getW(a),j.getW(b))
    assert.equal(j.getW(a),j.getW(c))
  }
  return Array.from(unique,i=>{
    const bone=bones[j.getX(i)].name
    assert.equal(j.getW(i),bone==='Head'?head:trunk)
    assert.equal(bones[j.getY(i)].name,'Spine01')
    joints.set(-j.getZ(i),bone)
    offsets?.set(-j.getZ(i),[g.attributes.uv.getX(i),g.attributes.uv.getY(i)])
    return -j.getZ(i)
  })
}

test('all 200 jobs fit all four rigs with distinct non-colour geometry at every distance',()=>{
  const {data,width,height}=costumeTexture().image
  assert(data.every(Number.isFinite))
  assert(data.byteLength<=2*1024*1024)
  assert(width<=2048&&height<=2048)
  assert.equal(designs.length,200)
  assert.equal(Object.keys(outfits).length,200)
  assert.equal(Object.values(outfits).filter(o=>o.rare).length,8)
  assert.equal(costumeRow(undefined,2),0)
  assert.equal(costumeRow('unknown',1),0)
  assert(data.subarray(0,width*4).every(n=>n===0))
  const used=new Set()
  for(const id of Object.keys(outfits))for(let model=0;model<4;model++){
    const row=costumeRow(id,model)
    assert(row>0&&row<height&&!used.has(row))
    used.add(row)
    assert(data.subarray(row*width*4,row*width*4+3).every(n=>Number.isInteger(n)&&n>0&&n<=0xffffff))
  }
  for(const lod of [0,1,2]){
    const cols=columns(lod)
    assert(cols.every(i=>i>0&&i<width))
    for(let model=0;model<4;model++){
      const unique=new Map()
      for(const id of Object.keys(outfits)){
        const row=costumeRow(id,model)*width
        const coordinates=[]
        for(const col of cols){
          const base=4*(row+col)
          if(!data[base+3])continue
          const x=data[base],y=data[base+1],z=data[base+2]
          assert(Math.abs(x)<.55&&Math.abs(z)<.55&&y>.4&&y<2.1,id+' outside bind bounds')
          coordinates.push(Math.round(x*1000),Math.round(y*1000),Math.round(z*1000))
        }
        assert(coordinates.length>0)
        const shape=coordinates.join(',')
        assert(!unique.has(shape),id+' duplicates '+unique.get(shape)+' on rig '+model+' LOD '+lod)
        unique.set(shape,id)
      }
    }
  }
})

test('work hats fit the eye pivot without oversized peaks or crowns',()=>{
  // Millimetres from the shared eye line. Keep protective brims clear of
  // the face and allow the cook and farm worker distinct silhouettes.
  for(const [id,maxWidth,maxTop] of [['KIT-01',280,260],['KIT-03',290,208],
    ['BLD-02',285,202],['BLD-06',312,202],['AGR-01',360,205]]){
    const pieces=[],capture=(x,y,z,w,h,d,c,r=1)=>pieces.push([y-h/2,y+h/2,w*Math.max(1,r)])
    const skip=()=>{}
    designs.find(d=>d.id===id).draw(capture,capture,skip,skip,skip)
    assert.equal(pieces.length,2)
    for(const [bottom,top,width] of pieces){
      assert(bottom>=24&&top<=maxTop&&width<=maxWidth,id+' '+[bottom,top,width])
    }
  }
})

test('a close work cap has a bevel and a shaped peak without adding accessory vertices',()=>{
  const {data,width}=costumeTexture().image
  for(const id of ['KIT-01','KIT-03','BLD-02','AGR-01'])for(let i=0;i<4;i++){
    const row=costumeRow(id,i)*width
    const sample=(offset,channel)=>Array.from({length:16},(_,j)=>data[(row+offset+j)*4+channel])
    const height=sample(1,1)
    const colours=sample(1,3)
    assert(new Set(height.map(h=>Math.round(h*1000))).size>=3,id+' lacks a shoulder to the crown')
    assert(new Set(colours).size>=2,id+' lacks lower shading')
    const brim=sample(17,1)
    assert(Math.max(...brim.slice(0,8))-Math.min(...brim.slice(0,8))>.003,id+' rigid brim')
    assert(Math.min(...height)>1.43&&Math.max(...height)<1.96)
    for(let j=0;j<8;j++)assert(brim[j+8]>brim[j])
  }
})

test('the common construction fallback keeps the issued hard hat and reflective safety uniform on every rig',()=>{
  const game={seedInt:20261228,day:5}
  const actor={id:16,attire:attireCode(game.seedInt,16,{preset:16,region:'british'})}
  const outfit=actorOutfit(game,actor,true)
  assert.ok(outfit.items.some(g=>g.id==='highVis'))
  assert.ok(outfit.items.some(g=>g.id==='hardHat'))
  const texture=costumeTexture(),{data,width}=texture.image
  try{
    for(const lod of [0,1,2]){
      const joints=new Map(),cols=columns(lod,joints).filter(i=>joints.get(i)==='Head')
      for(let model=0;model<4;model++){
        const row=crowdRow(actor,model,game.seedInt),base=row*width*4
        assert.equal(row,costumeRow('BLD-04',model))
        assert.equal(data[base],0xe7d73a)
        for(const feature of ['reflect','covered','boots'])assert.ok(data[base+3]&(1<<uniformPatterns.indexOf(feature)))
        const crown=cols.filter(i=>data[base+4*i+3]).map(i=>data[base+4*i])
        assert.ok(Math.max(...crown)-Math.min(...crown)>.12)
      }
    }
  }finally{texture.dispose()}
})

test('heavy kits keep distinct helmets, rigid plates and back cases at every crowd distance',()=>{
  const texture=costumeTexture(),{data,width}=texture.image
  for(const lod of [0,1,2]){
    const joints=new Map(),cols=columns(lod,joints)
    for(let model=0;model<4;model++){
      const points=(preset,joint)=>{
        const row=crowdRow({attire:preset},model,7)
        return cols.filter(i=>joints.get(i)===joint).map(i=>{
          const first=4*(row*width+i)
          return data.subarray(first,first+4)
        }).filter(p=>p[3])
      }
      function span(vertices){
        const x=vertices.map(p=>p[0])
        return Math.max(...x)-Math.min(...x)
      }
      const basic=span(points(41,'Head'))
      const profiles=new Set()
      for(const preset of [48,49,60]){
        const helmet=points(preset,'Head'),plate=points(preset,'Spine02'),pack=points(preset,'Hips')
        const label='preset '+preset+' rig '+model+' LOD '+lod
        assert(span(helmet)>basic*1.1,label+' ordinary helmet')
        assert(span(plate)>.34&&plate.every(p=>p[3]>0),label+' plate hidden under a rolled garment')
        assert(pack.some(p=>p[2]<-.30&&p[3]<0),label+' missing back case')
        profiles.add(Math.round(span(helmet)*1000))
      }
      assert.equal(profiles.size,3)
    }
  }
  texture.dispose()
})

test('a spare vest leaves heavy armour fitted and recoverable in its original fabric',()=>{
  const game={seedInt:7,day:1}
  for(const [preset,cut] of [[48,'heavyPlate'],[49,'eodSuit'],[60,'poweredChest'],[41,'plateCarrier']]){
    const id='sentry/'+preset,gear='vest'
    const attire=attireCode(game.seedInt,id,{preset,infected:true,environment:'military'})
    const actor={id,attire,gear},state=actorOutfit(game,actor,true)
    const fitted=uniformWithGear(state,gear),found=recoveredGarments(game,actor)
    const piece=state.items.find(i=>i.id===cut)
    assert(piece)
    if(preset===41){
      assert.equal(gearCut(state,gear),'vest')
      assert(fitted.items.some(i=>i.id==='vest'))
      assert.equal(found.found_plateCarrier,undefined)
      continue
    }
    assert.equal(gearCut(state,gear),undefined)
    assert.equal(gearFabric(game,actor),undefined)
    assert.equal(fitted,state)
    assert.deepEqual(found['found_'+cut],{color:piece.color,pattern:piece.pattern})
    assert.equal(found.vest,undefined)
  }
})

test('the shared street palette and worn silhouettes match the actual assembled clothes',()=>{
  const game={seedInt:91261,day:1}
  const climates=[{degrees:17},{degrees:2},{degrees:29},{degrees:17,weather:'Rain'},
    {degrees:25,climate:'desert'},{degrees:2,weather:'Snow'}]
  const texture=costumeTexture(),{data,width,height}=texture.image
  const seen=new Set()
  for(const preset of [1,2,4,6,7,13])for(let i=0;i<192;i++){
    const id='driver/'+i,model=i%4
    const attire=attireCode(game.seedInt,id,{infected:true,preset,...climates[i%climates.length]})
    const actor={id,attire},items=actorOutfit(game,actor,true).items
    const slot=name=>items.find(item=>garments[item.id].slot===name)
    const hat=slot('headwear')?.id,coat=slot('coat')?.id,outer=coat||slot('jacket')||slot('midlayer')
    const shade=basics[basicPalette(clothingKey(game.seedInt,id))]
    const packed=crowdRow(actor,model,game.seedInt),row=Math.floor(packed)
    const bits=(packed-row)*16384
    assert.equal(Math.fround(packed),packed)
    assert(row>0&&row<height-12)
    const first=row*width*4
    assert.equal(data[first],shade[outer?2:0])
    assert.equal(data[first+1],shade[1])
    assert.equal(data[first+2],shade[outer?0:2])
    assert.equal(bits&3,hat?['sunHat','bushHat','rainHat'].includes(hat)?3:['beanie','pomHat'].includes(hat)?2:1:0)
    assert.equal(!!(bits&4),!!slot('shoulderBag'))
    assert.equal(!!(bits&8),!!slot('backpack'))
    if(bits&15)assert.equal((bits>>4)&3,model)
    assert.equal(!!(bits&64),!!coat)
    assert.equal(!!(bits&128),!!slot('shorts'))
    assert.equal(!!(bits&256),!!slot('gloves'))
    assert.equal(!!(bits&512),!!outer&&(!coat||coat==='parka'))
    assert.equal(!!(bits&1024),hat==='snapback'||hat==='pomHat')
    assert.equal(bits>>11,slot('footwear').color>>>21)
    for(const item of items)seen.add(item.id)
  }
  for(const garment of ['beanie','pomHat','baseballCap','snapback','bushHat','sunHat',
    'rainHat','satchel','daypack','slingBag','trench','parka','cargoShorts','mittens'])assert(seen.has(garment),garment)
  texture.dispose()
})

test('shared street hats and carriers survive the actual far, middle and close costume indices',()=>{
  const texture=costumeTexture(),{data,width,height}=texture.image
  for(const lod of [2,1,0]){
    const joints=new Map(),offsets=new Map(),cols=columns(lod,joints,offsets)
    for(let model=0;model<4;model++){
      const points=(profile,bone)=>cols.filter(i=>joints.get(i)===bone).map(i=>{
        const a=4*((height-12+profile*4+model)*width+i)
        const [x,z]=offsets.get(i)
        if(lod===2&&bone==='Head'&&(i<=16||i>=33&&i<=40)){
          // Each of the four corners must clear the forehead and temples.
          const [cx,,cz,w,,d]=heads[model]
          assert(Math.abs(data[a]+x-.001*cx)>(i<=16?.081:.049)*w)
          assert(Math.abs(data[a+2]+z-.001*cz)>(i<=16?.087:.056)*d)
        }else assert(x===0&&z===0)
        return [data[a]+x,data[a+1],data[a+2]+z,data[a+3]]
      }).filter(p=>p[3])
      const cap=points(0,'Head'),knit=points(1,'Head'),wide=points(2,'Head')
      const span=(ps,c)=>Math.max(...ps.map(p=>p[c]))-Math.min(...ps.map(p=>p[c]))
      assert(span(cap,2)>span(knit,2)&&span(wide,0)>span(cap,0)*1.4)
      for(const hat of [cap,knit,wide])assert(hat.every(p=>p[1]>1.33&&p[1]<2.05&&p[3]>0))
      const shoulder=points(0,'Spine02'),pack=points(0,'Hips')
      assert(shoulder.length>=8&&shoulder.every(p=>p[2]>0&&p[3]>0))
      assert(pack.length>=8&&pack.every(p=>p[2]<0&&p[3]<0))
      assert(Math.min(...pack.map(p=>p[1]))>Math.max(...shoulder.map(p=>p[1])))
    }
  }
  texture.dispose()
})

test('a reused resident changes both kit and loot while a worn ruck replaces only the daypack',()=>{
  const game={seedInt:1879340059,day:1},actor={id:'lod/81',attire:133124}
  const before=actorOutfit(game,actor,true)
  assert(before.items.some(i=>i.id==='daypack'))
  const manifest=recoveredGarments(game,actor)
  assert(manifest.pack&&manifest.satchel)
  actor.gear='ruck'
  const equipped=uniformWithGear(before,actor.gear)
  assert(!equipped.items.some(i=>i.id==='daypack'))
  assert(equipped.items.some(i=>i.id==='satchel'))
  const dropped=recoveredGarments(game,actor)
  assert(!dropped.pack&&dropped.satchel)
  actor.id='lod/2'
  const fresh=actorOutfit(game,actor,true)
  assert.notEqual(fresh,before)
  assert(!fresh.items.some(i=>i.id==='daypack'))
  assert.deepEqual(fresh,actorOutfit(game,{...actor},true))
})
