import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {isShire} from '../Elsewhere/src/shires.js'
import {add,basis,centerBox,centroid,dist,hash,normal,polygon,random,rect,segDist2,tile} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {shireDoor,shireLeaf} from '../src/shire-doors.js'
import {cottageWindows,windowBays} from '../src/shire-windows.js'
import {fieldGate} from '../src/shire-field-gate.js'
import {shireGarden} from '../src/shire-gardens.js'
import {borderPlants} from '../src/shire-planting.js'
import {distantTurf,fieldSkyline,turfGrade} from '../src/shire-landscape.js'
import {shadeCode,shadeSalt,shadeSample,shadeUV} from '../src/window-dressing.js'
import {syncGlass} from '../src/glazing.js'
import {sectorGeometry} from '../src/sector-culling.js'
import {openPane,paneKey} from '../src/windows.js'
import {Land} from '../src/tiles.js'
import {gatheringFor} from '../src/stock/gathering.js'
import {streetFeatures} from '../src/street-lots.js'
import {districtVisits} from '../src/district-visits.js'

const origin=[5043432.63,-1558748.583]
const axis=[.8,.6]
function survey(Mesh=Batch){
  return {origin,seed:12345,owns:()=>true,blocks:[],base:new Mesh(origin),near:new Mesh(origin),glass:new Mesh(origin),
    h:p=>12+.007*(p[0]-origin[0]),solids:[],solidsAdded:0,solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})},
    finds:[],loot(id,p,y,kind,name,room,info){this.finds.push({id,p,y,kind,name,room,...info})}}
}
function soundMesh({data,indices}){
  assert.equal(data.length%STRIDE,0)
  assert.ok(data.length>0&&data.every(Number.isFinite))
  assert.equal(indices.length%3,0)
  assert.ok(indices.length>0&&indices.every(i=>i<data.length/STRIDE))
}

test('all cottage and parish door meshes stay in hinge space, preserving usable handle height',()=>{
  const sample={id:'p2/12/21/lot1',tags:{building:'church'}}
  const style={paint:0x59462d,leaded:true}
  assert.equal(shireLeaf(sample,undefined,false).split('/')[1],'parish')
  sample.tags.building='retail'
  assert.equal(shireLeaf(sample,style,true).split('/')[1],'shop')
  const keys=new Set()
  sample.tags.building='house'
  for(let i=0;i<48;i++){
    style.leaded=!!(i%2)
    sample.id='lot/'+i
    keys.add(shireLeaf(sample,style,false).split('/')[1])
  }
  assert.deepEqual([...keys].sort(),['boards','light','six'])
  for(const leaf of [...keys,'shop','parish']){
    const batch=shireDoor('shire/'+leaf+'/'+style.paint)
    soundMesh(batch)
    let fittings=0
    for(let i=0;i<batch.data.length;i+=STRIDE){
      const [x,y,z]=batch.data.subarray(i,i+3)
      assert.ok(x>-.18&&x<(leaf==='shop'?2:1.59)&&Math.abs(z)<.34,leaf)
      if(y>.85&&y<1.33&&Math.abs(z)>.077&&x>1)fittings++
    }
    assert.ok(fittings,leaf)
  }
})

test('the centre of each casement is a real opening with a reversible, stable glass slot',()=>{
  const t=survey(),f=polygon('terrace/4',rect(origin,axis,12,8),{building:'house'})
  const wall={len:12,mid:6,dw:1.42,front:true,q:basis(origin,axis),i:0,u:axis,flip:1,
    y:12,dy:3.1,levels:2,top:18.2,windows:[]}
  const interior={holes:[]},room={tier:1},finish={stone:0xceb986,frame:0xecdacc,leaded:true,mullion:true}
  const glass={room:f.id,wall:0,y:12,a:origin,u:axis,rise:3.1,levels:[interior.holes]}
  const door=windowBays(wall).find(b=>b.door)
  assert.equal(door.x,wall.mid)
  const gable=windowBays({...wall,front:false},[wall.q(6,-.63)])
  assert.ok(gable.length>=2&&gable.every(b=>Math.abs(b.x-6)>1.05+b.w*.5))
  cottageWindows(t,f,room,wall,finish,interior,null,glass)
  assert.ok(wall.windows.length>interior.holes.length&&interior.holes.length>=2)
  assert.equal(t.glass.n,interior.holes.length*4)
  const batch=t.glass.bake()
  soundMesh(batch)
  const geo=sectorGeometry(batch),record={glass:{geometry:geo},d:{solids:[{glazing:glass}]}}
  const mat=geo.attributes.surfaceData,pre=mat.getX(0)
  const salt=shadeSalt(f.id,0,t.seed)
  for(const cut of interior.holes){
    const key=paneKey(glass,cut,0)
    assert.ok(Math.abs(cut.x-6)>(cut.w+wall.dw)*.5)
    const p=add(origin,axis,cut.x)
    assert.equal(openPane(glass,p,12+cut.b+cut.h*.5,.19),true)
    assert.equal(openPane(glass,p,12+cut.b+cut.h*.5,.19,null,null,new Set([key])),false)
    const code=shadeCode(salt,0,cut.x,room.tier)
    const [u,v]=shadeUV(code),[x,y]=shadeUV(code+(cut.panes-1)*256)
    assert.equal(shadeSample(u+.125,v+.1875),shadeSample(x+.125,y+.1875))
    syncGlass(record,{glassVersion:1+cut.slot,brokenPanes:{[key]:true}})
    for(let i=0;i<4;i++)assert.equal(mat.getX(cut.slot+i),T.broken)
    syncGlass(record,{glassVersion:2+cut.slot,brokenPanes:{}})
    for(let i=0;i<4;i++)assert.equal(mat.getX(cut.slot+i),pre)
  }
  geo.dispose()
})

test('a working kitchen garden keeps its harvest and exact near layout through streaming',()=>{
  function populate(Mesh){
    const t=survey(Mesh)
    const veg=polygon('village/kitchen',rect(origin,axis,9.8,7.6),{leisure:'garden'},{shire:{kind:'vegetables'}})
    shireGarden(t,veg)
    borderPlants(t,add(origin,axis,11),axis,6.4,random(hash('garden')),true)
    return t
  }
  const full=populate(Batch),replay=populate(BatchLayout)
  for(const band of ['base','near']){
    assert.equal(full[band].n,replay[band].n)
    assert.equal(full[band].indices.length,replay[band].indices.length)
    soundMesh(full[band].bake())
  }
  assert.deepEqual(full.finds,replay.finds)
  assert.equal(new Set(full.finds.map(f=>f.id)).size,3)
  for(const f of full.finds){
    assert.ok(gatheringFor(f)?.regrowth)
    assert.ok(dist(origin,f.p)<5)
  }
})

test('a cottage wall on a steep bank beds each coping in its own masonry through a sector cut',()=>{
  const east=x=>[origin[0]+x,origin[1]]
  const wall={id:'cottage/return',p:[east(0),east(7.3)],tags:{height:'.82',barrier:'wall'},shire:{kind:'boundary'}}
  // One cut passes through a stone, the other through a mortar joint.
  for(const seam of [2.768,2.915])for(const [a,b] of [[0,seam],[seam,7.3]]){
    const mesh=C=>{
      const s=survey(C)
      s.box=[east(a)[0],origin[1]-2,east(b)[0],origin[1]+2]
      s.owns=p=>p[0]>=s.box[0]&&p[0]<s.box[2]
      s.h=p=>20+.48*(p[0]-origin[0])
      shireGarden(s,wall)
      return s
    }
    const s=mesh(Batch),layout=mesh(BatchLayout)
    assert.equal(s.base.n,layout.base.n)
    assert.equal(s.near.n,layout.near.n)
    assert.ok(s.solids.length>2)
    for(const c of s.solids)assert.ok(c.garden&&c.h<1.54)
    const {data}=s.near.bake()
    let top=0,base=0,border=false
    for(let i=0;i<data.length;i+=STRIDE){
      if(data[i+8]!==T.dressedStone)continue
      const x=data[i],y=data[i+1]-s.h(east(x))-.82
      assert.ok(x>=a-.0001&&x<=b+.0001)
      if(Math.abs(x-seam)<.0001)border=true
      if(y<0){base++;assert.ok(Math.abs(y+.054)<.0002)}
      else{top++;assert.ok(y>.048&&y<.111)}
    }
    assert.ok(base&&top)
    assert.equal(border,seam===2.768)
  }
})

test('five-bar field gate opens inwards, preserves the gap and meets the same hedges on the horizon',()=>{
  const t=survey(),posts=[-1,1].map(d=>add(origin,axis,d*1.88))
  fieldGate(t,{posts,shire:{u:axis}})
  const toward=normal(axis)
  assert.equal(t.solids.length,3)
  const path=[add(origin,toward,-3),add(origin,toward,4)]
  for(const {a,b,r} of t.solids){
    assert.ok(segDist2(a,...path)>(r+1.37)**2)
    assert.ok(segDist2(b,...path)>(r+1.37)**2)
  }
  soundMesh(t.base.bake())
  soundMesh(t.near.bake())
  const farm={id:'paddock',tags:{landuse:'meadow','elsewhere:village':'english'}}
  assert.ok(turfGrade(farm)>=4&&/^#[a-f0-9]{6}$/.test(distantTurf(farm)))
  assert.equal(turfGrade({tags:{landuse:'meadow'}}),-1)
  const vertices=[],indices=[],edge=add(posts[1],axis,53)
  const hedge={id:'paddock/hedge',p:[posts[1],edge],tags:{height:'1.4',barrier:'hedge'},shire:{kind:'boundary',field:true}}
  fieldSkyline([hedge],origin,t.h,(...args)=>vertices.push(args)-1,indices)
  assert.ok(vertices.length>=18&&vertices.flat().every(Number.isFinite))
  assert.ok(indices.length&&indices.every(i=>i>=0&&i<vertices.length))
})

test('the parish and pub remain on the shared atlas lots with playable walls, trades and roofs',()=>{
  const world=new World('Halcyon'),town=site(world,2,-21,7),box=centerBox(town.p,420)
  const raw=world.query(box,19),fs=streetFeatures(world,box,19,raw)
  const source=new Map(raw.map(f=>[f.id,f])),land=new Land(world)
  const bell=raw.find(f=>f.tags.building==='retail'&&f.tags.name==='The Bell')
  const church=raw.find(f=>f.tags.building==='church'&&isShire(f))
  assert.ok(bell&&church)
  const homes=fs.filter(f=>f.tags.building&&isShire(f))
  assert.ok(homes.length>40)
  for(const f of [bell,church]){
    assert.deepEqual(homes.find(g=>g.id===f.id)?.p,f.p)
    const [i,j]=centroid(f.p).map(tile)
    const sector=land.generate(i,j,0,'explore','coarse')
    const room=sector.rooms.find(g=>g.id===f.id)
    assert.ok(room?.shire,f.id)
    assert.ok(sector.doors.some(d=>d.shireLeaf?.startsWith(f===bell?'shire/shop/':'shire/parish/')))
    if(f===bell){
      assert.equal(room.business,'pub')
      assert.equal(room.name,bell.tags.name)
      assert.ok(sector.labels.some(l=>l.style?.inn&&l.text===room.name))
      const near=land.generate(i,j,0,'explore','near')
      assert.deepEqual([near.data.length/STRIDE,near.indices.length],sector.detailLayout)
      soundMesh(near)
    }
    for(const r of sector.rooms)if(r.roof?.shape==='shire'){
      const plot=source.get(r.id)
      assert.ok(isShire(plot))
      assert.equal(r.roof.cover,plot.tags['roof:material'])
      assert.ok(r.roofObstacles?.length,'chimney reserved at '+r.id)
      assert.ok(!Object.hasOwn(r,'flueTargets'),'planning record released')
    }
  }
  const arrival=districtVisits.get('parish-en')
  assert.equal(arrival.seed,world.seed)
  assert.equal(arrival.town,town.name)
})
