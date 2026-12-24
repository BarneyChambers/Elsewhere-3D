import test from 'node:test'
import assert from 'node:assert/strict'
import {shireLane} from '../Elsewhere/src/shires.js'
import {area,centerBox,dist,inShape,inside,line,linedRoute,polygon,rect,tileAt,width} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {planJunctions} from '../src/junctions.js'
import {groundInk,paint,roadInk} from '../src/ground.js'
import {roadMaterials,roadSurface,surfaceRoads,villageTarBlue} from '../src/road-profile.js'
import {roadContact} from '../src/road-grip.js'
import {villageVerge} from '../src/shire-lanes.js'
import {parkedOn,ways} from '../src/streets.js'

const village={'elsewhere:village':'english'}
const seed=8234
function road(id,p,highway='residential',extra={}){
  const tags={highway,surface:'asphalt',...extra}
  shireLane(tags)
  return line(id,p,tags)
}
const cottage=(x,z=8.8)=>polygon('cottage/'+x,rect([x,z],[1,0],8.4,7.6),{...village,building:'house'})
const street=road('Brook Row',[[-48,0],[80,0]])
const garden=line('Bloom/access',[[18,0],[18,5]],
  {...village,highway:'footway',surface:'paving_stones',access:'private',width:'1.4'})
const drive=line('Ash/access',[[0,0],[0,6.2]],
  {...village,highway:'service',service:'driveway',surface:'compacted',access:'private',width:'3.2'})

function sector(source,origin=[0,0],Mesh=Batch){
  const box=centerBox(origin,64),fs=surfaceRoads(source,seed)
  const paths=fs.filter(f=>f.kind==='line'&&f.tags.highway)
  const tile={seed,origin,fs,box,paths,features:fs,roads:paths,base:new Mesh(origin),near:new Mesh(origin),
    solids:[],wrecks:[],tracks:[],stations:[],vehicles:[],shadows:[],env:{biome:'grass'},
    blocks:fs.filter(f=>f.tags.building),junctions:planJunctions(fs,box),
    owns:p=>tileAt(p)===tileAt(origin),
    h:p=>13+.06*p[0]-.03*p[1]+(inside(p,box)?0:5)}
  for(const f of paths)ways(tile,f)
  return tile
}
function vertices(mesh,material){
  const {data,indices}=mesh.bake(),points=[]
  assert.ok(data.every(Number.isFinite))
  assert.ok(indices.every(i=>i<mesh.n))
  for(let k=0;k<data.length;k+=STRIDE)if(data[k+8]===material)
    points.push([data[k]+mesh.origin[0],data[k+1],data[k+2]+mesh.origin[1]])
  return points
}

test('the macadam follows each village survey cut and span, keeping the mapped width and surface types',()=>{
  const f=road('lane/bridge/1',[[80,0],[102,0]],'residential',{bridge:'yes','bridge:material':'stone'})
  const path=road('green',[[-8,0],[-8,12]],'footway')
  const setts=road('The Square',[[0,0],[4,0]],'living_street',{surface:'paving_stones'})
  const source=[street,f,drive,garden,path,setts],before=structuredClone(source)
  const fs=surfaceRoads(source,seed)
  assert.deepEqual(source,before)
  assert.deepEqual(fs.map(f=>f.roadSurface||roadSurface(f.tags)),
    ['worn_asphalt','worn_asphalt','compacted','paving_stones','gravel','paving_stones'])
  assert.equal(roadInk(path.tags),roadMaterials.gravel)
  assert.equal(width(street.tags),4.9)
  assert.equal(width(street.tags),width(f.tags))
  assert.ok(fs.every((f,i)=>f.p===source[i].p&&f.tags===source[i].tags))
  assert.equal(linedRoute(road('approach',street.p,'tertiary').tags),false)
  assert.equal(linedRoute({highway:'tertiary',surface:'asphalt'}),true)
})

test('a one-sided walk fronts the row, dips for the foot gate and leaves the entire private drive open',()=>{
  const fs=[street,garden,drive,...[-28,-17,-6,7,18,29].map(x=>cottage(x))]
  const d=sector(fs),layout=sector(fs,[0,0],BatchLayout)
  assert.deepEqual(layout.shireWalks,d.shireWalks)
  assert.equal(d.shireWalks.length,2)
  assert.ok(d.shireWalks.every(f=>f.box[1]>=2.45&&f.box[3]<=3.55))
  assert.ok(d.shireWalks.some(f=>inShape([18,3],f)))
  assert.ok(!d.shireWalks.some(f=>inShape([1.57,3.16],f)))
  assert.equal(d.solids.length,0)
  for(const pass of ['base','near']){
    assert.equal(layout[pass].n,d[pass].n)
    assert.equal(layout[pass].indices.length,d[pass].indices.length)
  }
  const stones=vertices(d.base,T.dressedStone)
  const top=stones.filter(([x,y,z])=>y>d.h([x,z]))
  assert.ok(top.some(([x,y,z])=>y-d.h([x,z])>.058))
  assert.ok(top.some(([x])=>Math.abs(x-18)<.49))
  assert.ok(top.every(([x,y,z])=>Math.abs(x)>1.6&&(Math.abs(x-18)>.49||y-d.h([x,z])<.028)))
  assert.ok(vertices(d.near,T.weeds).some(([x,y,z])=>z<0))
  const space={get:()=>d}
  assert.equal(roadContact(space,[13,0]).label,'Worn asphalt')
  assert.equal(roadContact(space,[13,3]).name,'asphalt')
  assert.equal(roadContact(space,[0,3]).label,'Compacted')
  assert.equal(roadContact(space,[13,-3]).name,'grass')
  assert.equal(roadContact(space,[13,3],true).name,'snow')
  const isolated=sector([street,cottage(14)])
  assert.equal(isolated.shireWalks,undefined)
})

test('offsets share a mitre around bends and an oblique flag meets the adjacent sector at its true grade',()=>{
  const bend=road('Rosemary Lane',[[-48,-4],[0,0],[50,-5]])
  const d=sector([bend,...[-24,-12,0,12,24].map(x=>cottage(x))])
  assert.equal(d.shireWalks.length,2)
  const [a,b]=d.shireWalks
  assert.ok(dist(a.p[1],b.p[0])<1e-7)
  assert.ok(dist(a.p[2],b.p.at(-1))<1e-7)
  const lane=road('Hill Street',[[-80,-6],[180,5]])
  const fs=[lane,...[37,49,61,73,85,97,109].map(x=>cottage(x))]
  function seam(origin){
    const tile=sector(fs,origin),section=vertices(tile.base,T.dressedStone)
    assert.ok(section.every(([x,y,z])=>x>=tile.box[0]&&x<=tile.box[2]&&y<tile.h([x,z])+.09))
    const ends=section.filter(([x])=>Math.abs(x-64)<1e-5)
    assert.ok(ends.length>=6)
    return new Set(ends.map(([,y,z])=>[y.toFixed(4),z.toFixed(4)].join('/')))
  }
  assert.deepEqual(seam([0,0]),seam([128,0]))
})

test('a footway tapers into turf and covers the entire mapped run without open slab joints',()=>{
  const d=sector([street,cottage(-14),cottage(-3),cottage(8)])
  assert.equal(d.shireWalks.length,1)
  const [{p,box}]=d.shireWalks
  assert.ok(dist(p[0],p.at(-1))<.45&&dist(p[1],p[2])<.45)
  assert.ok(box[3]-box[1]>1)
  assert.ok(d.shireEarth.some(r=>r.some(q=>q[1]>box[3])))
  const {data,indices}=d.base.bake()
  const point=i=>[data[i*STRIDE],data[i*STRIDE+2]]
  let cover=0
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    if(data[a*STRIDE+8]===T.dressedStone)cover+=Math.abs(area([point(a),point(b),point(c)]))
  }
  // The battered kerb projects 24 mm past the face on the map.
  assert.ok(Math.abs(cover-Math.abs(area(p))-.024*dist(p[0],p[1]))<.0001)
  const stones=vertices(d.base,T.dressedStone)
  const toes=stones.filter(([x])=>Math.abs(x-box[0])<.003||Math.abs(x-box[2])<.003)
  assert.ok(toes.length>0&&toes.every(([x,y,z])=>y-d.h([x,z])<.016))
})

test('a stone crossing has flush pitching on the dry bank with a clear deck and no new collision walls',()=>{
  const approach=road('Church Hill',[[-34,0],[0,0]])
  const span=road('Church Hill/bridge/34',[[0,0],[26,0]],'residential',{bridge:'yes','bridge:material':'stone'})
  const deck={id:span.id,p:span.p,r:2.72,structure:{path:span.p}}
  const d=sector([])
  d.fs=[approach,span]
  d.riverDecks=new Map([[span.id,{shire:{stone:0xb7a589},surface:deck}]])
  d.crossings=[deck]
  villageVerge(d,approach,...approach.p,[1,0],[0,1],0,34,34,1)
  const pitching=vertices(d.base,T.dressedStone)
  assert.ok(pitching.length>0)
  assert.ok(pitching.every(([x,y,z])=>x<0&&x>=-7&&Math.abs(z)>2.45&&y<d.h([x,z])+.07))
  assert.equal(d.solids.length,0)
})

test('village lanes retain drivable car pitches without the street wrecks or utility-pole runs',()=>{
  let pitches=0
  for(let i=0;i<32&&pitches<3;i++){
    const tile=sector([road('Lane '+i,[[-62,0],[62,0]],'tertiary')]),replay=[]
    for(const f of tile.paths)parkedOn(tile,f,(id,p,r)=>replay.push({id,p,model:r.int(0,3)}))
    assert.deepEqual(tile.vehicles.map(({id,p,model})=>({id,p,model})),replay)
    assert.equal(tile.wrecks.length,0)
    assert.equal(tile.solids.length,0)
    pitches+=replay.length
  }
  assert.ok(pitches>0)
})

test('the lane, real T-junction and bridge share unmarked surface ink, even on a wide approach',t=>{
  const inks=[]
  globalThis.Path2D=class{moveTo(){} lineTo(){} closePath(){}}
  globalThis.OffscreenCanvas=class{
    getContext(){return this}
    save(){} restore(){} beginPath(){} setTransform(){} fillRect(){} fill(){}
    setLineDash(d){this.dash=d}
    stroke(){inks.push({ink:this.strokeStyle,width:this.lineWidth,dash:this.dash})}
    getImageData(x,z,w,h){return {data:new Uint8ClampedArray(w*h*4)}}
    isContextLost(){return true}
  }
  t.after(()=>{delete globalThis.OffscreenCanvas;delete globalThis.Path2D})
  const fs=surfaceRoads([
    road('High Street',[[-60,0],[0,0],[43,0]],'secondary',{width:'7.2'}),
    road('side',[[0,0],[0,51]],'unclassified'),
    road('bridge',[[43,0],[60,0]],'secondary',{width:'7.2',bridge:'yes','bridge:material':'stone'})
  ],seed)
  const origin=[0,0],box=centerBox(origin,64),junctions=planJunctions(fs,box)
  assert.equal(junctions.length,1)
  assert.equal(junctions[0].arms.length,3)
  assert.ok(junctions[0].arms.every(a=>!a.mark&&!a.edges))
  paint({origin,box,fs,junctions,riverDecks:new Map([['bridge',true]]),env:{biome:'grass'},shadows:[]},16)
  const ink=groundInk(roadMaterials.worn_asphalt)
  assert.equal(inks.filter(v=>v.width===7.2).length,2)
  assert.ok(inks.every(v=>v.ink.startsWith('rgb('+ink+',')&&v.ink.endsWith(','+villageTarBlue+')')&&!v.dash.length))
  // Even two rounded passes cannot cross into neutral road ink.
  assert.ok(villageTarBlue+2<128-2)
})
