// Offline study of real worker triangles. A small site supplies the same
// mesh, floor and collision interfaces as Sector, isolated from scenery.
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {studyParcel,taxonomyIndex} from '../Elsewhere/tools/fabric-lab.mjs'
import {fabricConcepts,fabricFor} from '../Elsewhere/src/fabric.js'
import {stairConcepts,stairCatalog} from '../Elsewhere/src/stair-concepts.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {doorLeaf} from '../src/door-leaf.js'
import {entranceLeaf} from '../src/aat-entrance.js'
import {hash,add,centerBox} from '../src/geo.js'
import {building,entry} from '../src/buildings.js'
import {streetFeatures} from '../src/street-lots.js'
import {undercroft} from '../src/aat-foundations.js'
import {renderBuilding} from './architecture-render.mjs'

export function construct(parcel){
  const {seed,origin,f,design}=parcel
  const door={id:f.id+'/door',kind:'point',p:[origin],tags:{entrance:'main'}}
  const fs=[f,door]
  const tile={
    seed,fs,ids:new Map(fs.map(g=>[g.id,g])),entrances:[door],pois:[],blocks:[f],
    base:new Batch(origin),near:new Batch(origin),glass:new Batch(origin),
    rooms:[],doors:[],solids:[],fixtures:[],spawns:[],containers:[],scenery:[],labels:[],lights:[],
    owns:()=>true,relief:{floor:()=>0},h:p=>-undercroft(f,p,design.foundation),
    solid(a,b,y,h,id){this.solids.push({a,b,y,h,id})},
    obstacle(...values){this.fixtures.push(values)},
    label(...values){this.labels.push(values);return true},
    prop(...values){this.scenery.push(values)},
    loot(...values){this.containers.push(values)}
  }
  building(tile,f)
  const room=tile.rooms[0]
  const opening=tile.doors[0]
  const batches=[tile.base.bake(),tile.near.bake(),tile.glass.bake()]
  if(opening)batches.push(closedDoor(opening,origin))
  return {room,door:opening,solids:tile.solids,
    concepts:fabricConcepts(design).concat(stairConcepts(room.stairs)),
    batches}
}

// Moving leaves live outside the three static tile batches. Use the same
// geometry and closed hinge pose as the live scene for visual comparisons.
function closedDoor(f,origin){
  const wood=f.store?0x384c55:[0x386162,0x62523f,0x73473d,0x4a5541][hash(f.id)%4]
  const mesh=f.entrance?entranceLeaf(f.entrance):doorLeaf(f.store,wood,f.shopfront)
  const {data}=mesh,[c,s]=f.u
  for(let i=0;i<data.length;i+=STRIDE){
    for(const j of [i,i+3]){
      const x=data[j],z=data[j+2]
      data[j]=x*c-z*s
      data[j+2]=x*s+z*c
    }
    data[i]+=f.a[0]-origin[0]
    data[i+1]+=f.y
    data[i+2]+=f.a[1]-origin[1]
  }
  return mesh
}

// Some components, such as stair fittings, are only known once a room
// actually fits. Reject impossible assemblies before building a mesh.
export function findBuilding({seed=0,terms=[],roof,trials=4096,...options}={}){
  const stairs=Object.values(stairCatalog).map(String)
  const needsFitting=terms.map(set=>stairs.some(id=>set.has(id)))
  for(let i=0;i<trials;i++){
    const parcel=studyParcel((seed+i)>>>0,options)
    if(roof&&parcel.design.roof!==roof)continue
    const features=fabricConcepts(parcel.design)
    if(!terms.every((set,j)=>features.some(id=>set.has(id))||
      (needsFitting[j]&&+parcel.f.tags['building:levels']>1)))continue
    const model=construct(parcel)
    if(terms.every(set=>model.concepts.some(id=>set.has(id))))return {parcel,model}
  }
}

export const imageCount=4096

// Review stops on generation changes. The map centres on the building,
// while exploration starts in front of its actual street door.
export function streetStart(world,place){
  // Wider roads can move a lot and its pins. Resolve the same fitted wall
  // and corner clearance as the game before projecting onto the street.
  const ids=new Map(streetFeatures(world,centerBox(place.p,60)).map(f=>[f.id,f]))
  const f=ids.get(place.id),door=ids.get(place.id+'/door')
  const d=f&&fabricFor(f.tags)
  if(!door||!d||['type','tradition','roof','foundation','outlet'].some(k=>d[k]!==place[k])||
    f.tags['addr:city']!==place.city||f.tags['addr:housenumber']+' '+f.tags['addr:street']!==place.address)
    throw Error('Review architecture stop '+place.id+' in '+place.seed)
  const {p,out}=entry({ids,entrances:[]},f)
  return add(p,out,2.7)
}

export function pixelDigest(batches){
  const rgba=renderBuilding(batches,96)
  return createHash('sha256').update(rgba).digest('hex').slice(0,24)
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [out,...args]=process.argv.slice(2)
  if(out==='--record'){
    const samples=Array.from({length:imageCount},(_,i)=>pixelDigest(construct(studyParcel(i)).batches))
    writeFileSync(new URL('../tests/architecture-pixels.json',import.meta.url),'[\n  '+samples.map(s=>JSON.stringify(s)).join(',\n  ')+'\n]\n')
    console.log('Recorded '+samples.length+' architecture renders')
  }else{
    if(!out?.endsWith('.png'))throw Error('Supply output.png and AAT IDs, or output.png --seed 104')
    const exact=args[0]==='--seed'
    if(exact&&(!/^\d+$/.test(args[1])||+args[1]>4294967295))throw Error('Expected a 32-bit unsigned seed')
    const tree=exact?null:taxonomyIndex()
    const match=findBuilding(exact?{seed:+args[1],trials:1}:{terms:args.map(id=>tree.descendants(id)),trials:100000})
    if(!match)throw Error('No matching design in sample')
    const {parcel,model:{batches,concepts}}=match
    const {default:sharp}=await import('sharp')
    await sharp(renderBuilding(batches,1024),{raw:{width:1024,height:1024,channels:4}}).png().toFile(out)
    console.log(JSON.stringify({seed:parcel.seed,design:parcel.design,concepts},null,2))
  }
}
