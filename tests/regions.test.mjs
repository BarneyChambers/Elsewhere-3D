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
import {cityAt,cityPlan,architecture,districts,massing,medinaAt} from '../src/regions.js'
import {dressWall,regionalWindow} from '../src/regional-trim.js'
import {Land} from '../src/tiles.js'
import {roofCorners} from '../src/chinese-roofs.js'
import {centerBox,centroid,roofHeight,tile,middle,dist,segDist2,width,inShape,add,sub,unit} from '../src/geo.js'

const locations={
  panel:'p0/74/-25',stone:'p0/0/0',lantern:'p0/70/-93',gallery:'p1/871/91',
  glass:'p0/-2/-124',tile:'p0/-102/16',court:'p1/-7/-423',veranda:'p0/65/-189',
  timber:'p0/42/8',brick:'p0/7/22'
}
const world=new World('Salt-1XQQGTC')
const town=id=>site(world,...id.slice(1).split('/').map(Number))

test('a porch lamp and numbered threshold belong to the solid pier beside the same Yorkbridge opening',()=>{
  const world=new World('Halcyon'),p=[836887.005,588966.926],land=new Land(world)
  const sector=land.generate(tile(p[0]),tile(p[1]),256)
  const f=sector.doors.find(f=>f.name==='64 Yorkbridge Road')
  assert(f&&f.porch)
  const room=sector.rooms.find(r=>r.id===f.id)
  const wall=room.walls.find(w=>w.holes.some(h=>h.door))
  const along=(f.porch.p[0]-wall.a[0])*wall.u[0]+(f.porch.p[1]-wall.a[1])*wall.u[1]
  assert(f.porch.y-f.y>1.95&&f.porch.y-f.y<2.32)
  for(const hole of wall.holes)assert(Math.abs(hole.x-along)>hole.w/2+.148)
  assert(!sector.lights.some(l=>l.p===f.porch.p))
  assert.equal(f.tags['addr:housenumber'],'64')
  assert(Math.abs(dist(f.a,f.b)-1.42)<1e-6)
  const layout=land.generate(tile(p[0]),tile(p[1]),256,'coarse')
  assert.deepEqual(f.porch,layout.doors.find(o=>o.id===f.id).porch)
  assert.deepEqual(layout.detailLayout,[sector.near.data.length/STRIDE,sector.near.indices.length])
})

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

test('Arabic towns retain old quarters in uplands and keep tall city centres contemporary',()=>{
  const mountain=town('p1/-706/268')
  const city=cityAt(world,mountain.id,mountain.p)
  assert.ok(city.mountain&&city.lang==='ar')
  assert.equal(city.family,'court')
  assert.ok(medinaAt(city,mountain.p))
  const capital=town('p0/-228/62')
  const towers=cityAt(world,capital.id,capital.p)
  assert.equal(towers.lang,'ar')
  assert.equal(towers.family,'glass')
  assert.equal(medinaAt(towers,capital.p),false)
  const axis=towers.key&1?[0,1]:[1,0]
  const outer=add(capital.p,axis,capital.r*(towers.key&2?.74:-.74))
  assert.ok(medinaAt(towers,outer))
  assert.equal(medinaAt({...towers,lang:'tr'},outer),false)
  const address={id:capital.id+'/block/lot4',tags:{building:'retail','building:levels':'3'}}
  assert.ok(architecture(world,address,outer).medina)
  assert.equal(architecture(world,address,capital.p).medina,undefined)
  const highrise={...address,tags:{building:'office','building:levels':'16'}}
  assert.equal(architecture(world,highrise,outer).medina,undefined)
  assert.equal(storeType('ar','jewelry'),'مجوهرات')
  assert.equal(storeType('ar','laundry'),'مغسلة')
})

test('Chinese towns use local joinery in every climate and share a plan across streaming boundaries',()=>{
  const samples=[
    ['p1/2773/-709','lane'],    // alpine
    ['p1/-954/375','lane'],   // inland
    ['p1/-955/376','wharf'],  // coastal
    ['p1/-980/289','wharf'],  // river
    ['p0/70/-93','avenue']    // northern capital
  ]
  for(const [id,type] of samples){
    const {p}=town(id),city=cityAt(world,id,p)
    assert.equal(city.lang,'zh')
    assert.equal(city.chinese,type)
    assert.equal(city.family,'lantern')
    const edge=[p[0]+1055,p[1]-988]
    assert.equal(cityAt(world,id+'/block/lot26',edge),city)
    const f={id:id+'/block/lot26',tags:{building:'retail','building:levels':'3'}}
    const a=architecture(world,f,p)
    assert.equal(a.chinese,type)
    assert.deepEqual(architecture(new World('Salt-1XQQGTC'),f,p),a)
  }
  const cold={temperature:.128,elevation:2150,biome:'alpine'}
  assert.equal(cityPlan('zh',cold,{t:1},6).chinese,'lane')
  assert.equal(cityPlan('ja',{biome:'forest'},{t:1},6).chinese,undefined)
  assert.equal(cityPlan('en',cold,{t:1},6).family,'timber')
})

test('limewashed lanes and timber galleries each have hundreds of distinct silhouettes',t=>{
  for(const id of ['p1/-954/375','p1/-955/376']){
    const [far,all]=facadeCount('lantern',id,1024)
    t.diagnostic(town(id).name+' · '+far+' base, '+all+' close')
    assert.ok(far>=600&&all>=800,id)
  }
})

test('Chinese doors retain the shop name and advertise the right trade',()=>{
  const trades=['laundry','beauty','florist','dentist','gift','bakery','pub','supermarket','optician','jewelry']
  const signs=trades.map(type=>storeType('zh',type))
  assert.equal(new Set(signs).size,trades.length)
  assert.ok(signs.every(sign=>/^\p{Script=Han}+$/u.test(sign)))
  const id='p1/-955/376',f={id:id+'/block/lot2',tags:{building:'retail'}}
  const a=architecture(world,f,town(id).p)
  const signsAtDoor=[]
  const t={base:new Batch(),near:new Batch(),blocks:[],lights:[],label:(...args)=>signsAtDoor.push(args)}
  const w={front:true,store:true,title:'南城便利店',type:'convenience',
    q:(x,d=0)=>[x,d],u:[1,0],out:[0,1],flip:1,len:9,cols:3,dy:3.12,levels:3,
    mid:4.5,dw:1.83,y:0,top:9.36,pitched:false}
  dressWall(t,f,a,w)
  const sign=signsAtDoor.find(args=>args[5]===w.title)
  assert.ok(sign&&sign[2]>=2.37)
  assert.ok(t.base.indices.every(i=>i<t.base.n))
  assert.ok(t.near.indices.every(i=>i<t.near.n))
})

test('themed streets respect Elsewhere parcels, levels, materials and roof geometry',t=>{
  const mapped={brick:T.brick,stone:T.ashlar,wood:T.siding,concrete:T.slab,plaster:T.plaster,metal:T.rust,
    glass:T.curtain,cob:T.plaster,bamboo:T.wood,felt:T.cloth,adobe:T.limewash}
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

test('old exchanges keep the same dome on the street and on the horizon',()=>{
  const {f,c,a}=roofLot('court','commercial',4)
  assert.ok(a.medina)
  const style={...a,pattern:{...a.pattern,crown:2}}
  const {accent}=cityRoof(f,c,style,4)
  assert.equal(accent?.feature,'dome')
  const tile={base:new Batch(c),near:new Batch(c)},far=[]
  raisedRoof(tile,accent,25.5)
  distantRoof(accent,25.5,c,(x,y,z)=>far.push([x,y,z])-1,[])
  const near=new Set(),key=(x,y,z)=>[x,y,z].map(Math.fround).join(',')
  const b=tile.base
  for(let i=0;i<b.n*STRIDE;i+=STRIDE)near.add(key(b.data[i],b.data[i+1],b.data[i+2]))
  assert.ok(far.length>100&&far.every(v=>near.has(key(...v))))
  assert.ok(far.every(([x,y,z])=>Math.abs(x)<12&&Math.abs(z)<9&&y>=25.5))
})

test('riverside balustrades leave the bridges, paths and shop entrances clear in Futing',()=>{
  const p=[-15385752,4537695],land=new Land(world)
  const sector=land.generate(...p.map(tile),0)
  const fences=sector.solids.filter(s=>s.fence===1.03)
  assert.ok(fences.length>8)
  const fs=world.query(centerBox(sector.origin,109),19)
  const roads=fs.filter(f=>f.kind==='line'&&f.tags.highway&&!f.tags.tunnel)
  const banks=fs.filter(f=>f.tags.water==='river')
  assert.ok(roads.some(f=>f.tags.bridge)&&banks.length)
  for(const fence of fences){
    const p=middle(fence.a,fence.b),r=dist(fence.a,fence.b)*.5
    assert.ok(!banks.some(f=>inShape(p,f)))
    assert.ok(!sector.doors.some(door=>segDist2(door.p,fence.a,fence.b)<1))
    for(const path of roads)for(let i=1;i<path.p.length;i++){
      assert.ok(segDist2(p,path.p[i-1],path.p[i])>(width(path.tags)*.5+r+fence.r)**2,path.id)
    }
  }
})

test('the two swept eaves share one tip on a skew corner',()=>{
  const ring=[[0,0],[5,0],[7,6],[0,6]]
  const first={u:[1,0],out:[0,-1],index:0}
  const axis=unit(sub(ring[2],ring[1]))
  const next={u:axis,out:[axis[1],-axis[0]],index:1}
  const a=roofCorners(first,ring)[1],b=roofCorners(next,ring)[0]
  const left=add(first.out,first.u,a),right=add(next.out,next.u,-b)
  assert.ok(dist(left,right)<1e-8)
})

test('flat-roof clerestories and solar collectors use one bounded profile at both distances',()=>{
  const {f,c,a}=roofLot('lantern','house',4)
  for(const [crown,feature] of [[2,'clerestory'],[3,'solar']]){
    const style={...a,chinese:'lane',pattern:{...a.pattern,crown}}
    const {accent}=cityRoof(f,c,style,4)
    assert.equal(accent.feature,feature)
    const tile={base:new Batch(c),near:new Batch(c)},vertices=[]
    raisedRoof(tile,accent,25.5)
    distantRoof(accent,25.5,c,(x,y,z)=>vertices.push([x,y,z])-1,[])
    // Batch stores Float32 positions. Compare those exact stored values
    // so a shared vertex just on a centimetre boundary cannot round apart.
    const indices=new Set(),key=(x,y,z)=>[x,y,z].map(Math.fround).join('/')
    for(const m of [tile.base,tile.near])for(let i=0;i<m.n*STRIDE;i+=STRIDE){
      const [x,y,z]=m.data.subarray(i,i+3)
      assert.ok(Math.hypot(x,z)<=9&&y>=25.5)
      indices.add(key(x,y,z))
    }
    for(const v of vertices)assert.ok(indices.has(key(...v)))
  }
})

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

test('a late direction board displaces only ordinary signs and releases spare rows',()=>{
  const labels=[],sheet=new LabelAtlas(labels),painted=[]
  for(let i=0;i<200;i++)sheet.submit('Shop '+i,0,8,null,false,cell=>painted.push(cell.text))
  assert.ok(sheet.late.length>0)
  for(let i=0;i<8;i++)sheet.submit('Road '+i,0,8,null,true,cell=>painted.push(cell.text))
  sheet.finish()
  assert.equal(sheet.late.length,0)
  assert.equal(sheet.criticalOmitted,0)
  assert.equal(painted.filter(v=>v.startsWith('Road')).length,8)
  assert.equal(painted.length,168)
  assert.equal(sheet.omitted,40)
  sheet.submit('No space',0,8,null,true,()=>assert.fail())
  assert.equal(sheet.criticalOmitted,1)
  sheet.submit('Road 3',0,8,null,true,cell=>assert.equal(cell.text,'Road 3'))
  assert.equal(sheet.omitted,41)
  sheet.finish()
  assert.equal(painted.length,168)
})
