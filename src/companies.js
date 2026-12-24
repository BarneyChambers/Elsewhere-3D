import {dist,dot,unit,normal,sub,area,hash,roll} from './geo.js'

// A lease only fills an anonymous commercial unit. The Elsewhere amenity,
// address, street entrance and footprint always take precedence. The order
// matches the two columns and four rows on the painted advertising sheet.
export const companies=[
  {name:'Sunray Motors',business:'car_repair',type:'tools',ink:0xa13220,trim:0xf0af4d,style:1,
    room:'bench industrial pallet bookcase counter',stock:'scrap wire parts gloves fuel service wrench',products:'roadbook toolbox',crate:'Motor spares'},
  {name:'Petrel Air Tours',business:'station',type:'library',ink:0x1f5d62,trim:0xd7e8ca,style:3,
    room:'counter armchair files desk bookcase',stock:'compass boardingPass satchel binoculars watch boots',products:'flightbag silk',crate:'Unclaimed baggage'},
  {name:'Comet Cycle Works',business:'bicycle',type:'tools',ink:0x263e62,trim:0xed8f43,style:4,
    room:'bench rack industrial pallet desk',stock:'wire parts tape wrench scrap gloves',products:'bell toolroll',crate:'Cycle spares'},
  {name:'Copper Kettle',business:'cafe',type:'food',ink:0x70291c,trim:0xc58f53,style:3,
    room:'dining armchair table dining plant',stock:'coffee coffee milk sugar chocolate pastry',products:'flask shortbread',crate:'Roaster’s order'},
  {name:'Starling Photo',business:'art',type:'parts',ink:0x314f58,trim:0xd9b882,style:3,
    room:'desk lamp bookcase cabinet counter',stock:'camera camera postcard cell binoculars watch',products:'slides lens',crate:'Optical equipment'},
  {name:'Northline Freight',business:'post_office',type:'parts',ink:0x1b384c,trim:0xd6b366,style:2,
    room:'pallet desk files pallet industrial',stock:'waybill postcard tape coins letter book',products:'parcel postbag',crate:'Returned parcels'},
  {name:'Daybreak Fruit Co.',business:'greengrocer',type:'food',ink:0x42604a,trim:0xf2c451,style:1,
    room:'market pallet market fridge market',stock:'lemon apple pear juice marmalade tomato',products:'citrus orange',crate:'Fruit delivery'},
  {name:'Night Owl Radio',business:'electronics',type:'parts',ink:0x372e4b,trim:0xe7ba84,style:4,
    room:'bench industrial desk rack armchair',stock:'radio cassette cell wire fuse parts',products:'valve dynamo',crate:'Studio equipment'}
].map((company,index)=>({...company,index,products:company.products.split(' '),stock:company.stock.split(' '),room:company.room.split(' ')}))

const workshops=[0,2,5,6,7]
const highStreet=[3,4,6,7,2,4,3,6]
export function tenant(f,seed,business){
  const t=f.tags
  if(!vacant(t,business))return
  const n=hash(f.id+'/lease',seed)
  // Consecutive lots in a strip walk a permutation of the local mix.
  // Deriving the strip from its id keeps it independent of tile order.
  const row=f.id.match(/^(.*\/lot\d+-)(\d+)$/)
  const start=row?hash(row[1]+'lease',seed):n
  const slot=(start>>>8)+(row?Number(row[2])*(start%2?3:1):0)
  if(t.building==='retail')return n%4?companies[highStreet[slot%highStreet.length]]:undefined
  if(t.building==='warehouse'||t.building==='industrial')return companies[workshops[slot%workshops.length]]
  if(t.building==='commercial')return n%6?companies[slot%companies.length]:undefined
}

const vacant=(t,business)=>!(business||t['elsewhere:village']==='english'||t.name||t.shop||t.amenity||t.tourism||t.office||t.historic||t.aeroway||t.industrial)

// Local public counters can take a remaining shopfront. They have no chain
// index, branded stock or advertising mural. Never mutate the atlas feature.
export function serviceTenant(f,seed,occupied){
  const t=f.tags
  if(!vacant(t,occupied)||!['commercial','retail'].includes(t.building)||
    f.ghost||f.campus||f.abbey||f.wing||f.isle||f.polder||f.port||Math.abs(area(f.p))<75)return
  const n=roll(hash(f.id+'/public',seed))
  if(n<1/12)return {tags:{amenity:'police',name:'Police station'},ink:0x234776}
  if(n<1/8)return {tags:{amenity:'fire_station',name:'Fire station'},ink:0x943b35}
}

// Pick the long wall most opposite the public entrance. It can be the back
// of an L rather than (entrance + 2), or a short return on a corner lot.
export function tradeDesign(f,e,seed,shop){
  const {building}=f.tags
  const industrial=building==='industrial'||building==='warehouse'||building==='hangar'
  const retail=building==='retail'
  if(!industrial&&!retail&&!['commercial','apartments','hospital','hotel','office'].includes(building))return
  const h=hash(f.id+'/architecture',seed),ps=f.p
  let rear=-1,score=0
  const flip=area(ps)>0?-1:1
  for(let i=0;i<ps.length;i++){
    if(i===e.wall)continue
    const a=ps[i],b=ps[(i+1)%ps.length],u=unit(sub(b,a))
    const facing=-flip*dot(normal(u),e.out)
    const span=dist(a,b)
    if(span<6.7||facing<.22)continue
    const points=span*(.44+.56*facing)
    if(points>score){score=points;rear=i}
  }
  const family=industrial?2:shop&&(shop.index===4||shop.index===7)?1:h%3
  const ink=shop?.ink||[0x46595a,0x3b5249,0x7b3928,0x3b4758][(h>>>11)%4]
  const rim=shop?.trim||[0xdacbac,0xc3ba9d,0xa7b1a2][family]
  return {h,rear,family,ink,rim,industrial,retail,shop}
}

