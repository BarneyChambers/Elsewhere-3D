import {dist2,hash,inShape,segDist2,SIZE,tile,width} from '../geo.js'
import {phrase} from '../message-format.js'
import {pages} from './stories.js'

export const spacing=144
export const available=g=>!!g&&(g.mode==='survival'||g.mode==='explore')&&!g.benchmark&&!g.dead&&g.health>0
export const outside=g=>available(g)&&!g.flight&&!g.passenger&&!g.pilot&&!g.helm&&!g.driving&&!g.trainTrip&&
  !g.seat&&!g.board&&!g.air&&!g.support&&!g.vault&&!g.descent&&!g.swimming&&!g.interaction&&!g.placement&&!g.room&&
  !!g.space?.get?.(g.p)&&!g.space.metro?.(g.p,g.y)&&!g.space.room(g.p,g.y)&&!g.space.water(g.p,g.y)&&
  Math.abs(g.space.ground(g.p,g.y)-g.y)<.35

// Contact, drawing and a requested walking trace agree when rising water,
// changed scenery or a parked vehicle has covered the printed point.
export function clearStop(s,{p,y}){
  return !!s.get(p)&&!s.room(p,y)&&!s.water(p,y)&&Math.abs(s.ground(p,y)-y)<=.18&&!s.solid(p,y,.11,.51)
}

function motif(f){
  const t=f.tags
  if(f.fall)return 'falls'
  if(t.natural==='peak')return 'peak'
  if(t.man_made==='lighthouse')return 'light'
  if(f.ghost)return 'ghost'
  if(f.abbey)return 'abbey'
  if(f.hydro&&f.hydro.kind!=='pool')return 'dam'
  if(f.polder&&['pump','dyke','mill','quay','ditch'].includes(f.polder.kind))return 'polder'
  if(f.campus)return 'campus'
  if(f.port||t.amenity==='ferry_terminal'||t.man_made==='pier')return 'quay'
  if(f.karst||f.formation&&['summit','scarp','mouth','lookout','outcrop'].includes(f.formation.part))return 'rocks'
  if(f.canyon)return 'canyon'
  if(f.pass)return 'pass'
  if(f.yard)return 'yard'
  if(f.waterscape)return 'flood'
  if(f.isle?.number||['station','tidal'].includes(f.isle?.role))return 'island'
  if(t.railway==='station'||t.railway==='platform'||t.public_transport==='station'||f.transit?.platform)return 'station'
  if(t.aeroway==='terminal'||t.aeroway==='aerodrome')return 'airfield'
  if(f.viewing||t.historic==='monument'||t.tourism==='artwork'||['pitch','playground','stadium'].includes(t.leisure))return 'square'
  if(f.delta||t.natural==='beach'||t.natural==='coastline')return 'shore'
}

function range(p,f){
  if(f.fall)return Math.max(0,Math.sqrt(dist2(p,f.fall.pool))-f.fall.radius)
  if(f.kind==='point')return Math.sqrt(dist2(p,f.p[0]))
  if(f.kind==='area'&&f.box&&inShape(p,f))return 0
  const a=f.p,first=f.kind==='area'?0:1
  let d=Infinity
  for(let i=first;i<a.length;i++)d=Math.min(d,segDist2(p,a[i],a.at(i-1)))
  return Math.sqrt(d)
}

const indexed=new WeakMap()
function candidates(d){
  if(!d.features)return []
  let row=indexed.get(d)
  if(row?.source!==d.features||row.size!==d.features.length){
    row={source:d.features,size:d.features.length,sites:[]}
    for(const f of d.features){
      const kind=motif(f)
      if(kind)row.sites.push({f,kind})
    }
    indexed.set(d,row)
  }
  return row.sites
}

// Inspect only existing surface records at the player's feet. A marker
// across the atlas, a postcard ID and a look through glass are not visits.
// Overlapping clips of a district share an ID. Break ties by that ID so
// the stream order and UI language never choose the next stamp.
function landmark(g,p){
  const r=34
  let best
  for(let i=tile(p[0]-r);i<=tile(p[0]+r);i++)for(let j=tile(p[1]-r);j<=tile(p[1]+r);j++){
    const d=g.space.get([i*SIZE,j*SIZE])
    if(!d)continue
    for(const {f,kind} of candidates(d)){
      const metres=range(p,f)
      if(metres>r)continue
      const rank=metres+(f.tags.name?0:5)+(kind==='shore'?12:0)+
        (f.ghost?.kind==='town'||f.campus?.kind==='campus'?16:0)+
        (f.ghost?.kind==='lane'||f.ghost?.kind==='door'?6:0)
      if(!best||rank<best.rank||rank===best.rank&&f.id<best.id){
        const place=f.canyon?.id||f.waterscape?.id||f.yard?.id||f.campus?.centre||f.ghost?.centre||
          f.polder?.centre||f.abbey?.centre||f.fall?.pool||f.isle?.id||f.airportId||f.id
        best={kind,id:f.id,place,name:f.canyon?.name||f.tags.name||f.tags.ref,rank}
      }
    }
  }
  return best
}

function hinterland(g,d,p){
  const road=g.space.road(p)
  if(road&&road.d<width(road.feature.tags)/2+9||d.garrison||d.rooms.length>5)return
  if(g.space.nearby(p,'doors',16).length)return
  const {biome,temperature}=d.env||{}
  if(!biome)return
  if(['tundra','alpine','taiga','ice'].includes(biome)||temperature<.22)return 'cold'
  if(biome==='upland')return 'rise'
  if(biome==='rainforest')return 'canopy'
  if(biome==='savanna')return 'savanna'
  if(['wetland','lake','pond'].includes(biome))return 'marsh'
  if(biome==='ocean')return 'shore'
  if(['desert','dunes','scrub','steppe'].includes(biome))return 'scrub'
  if(['forest','wood'].includes(biome))return 'wood'
  return 'meadow'
}

function label(s){
  return Array.from(String(s).replace(/[\s\p{Cc}\p{Bidi_Control}]+/gu,' ').trim()).slice(0,80).join('')||'Field post'
}

export function currentSheet(g){
  const book=g.trailBoxes
  if(!available(g)||book?.job||book?.pages.length===pages.length)return {}
  if(!outside(g))return {reason:phrase('box.outside','Stand on dry ground outdoors, on foot.')}
  return sheetAt(g,g.p,g.space.ground(g.p,g.y))
}

// A scout checks the same chart as a walker. Only currentSheet can take
// a slip, and it always recomputes the address at the player's feet.
export function sheetAt(g,p,y){
  const d=g.space.get(p),nearest=landmark(g,p)
  const place=nearest&&hash(nearest.place+'|'+nearest.kind,g.seedInt)
  // A bay, polder or canyon can cover a whole district. It carries one
  // landmark stamp. Farther along, let dry open country host its ordinary
  // field post even if the same attraction still covers the ground.
  const site=g.trailBoxes?.pages.some(page=>page.key===place)?null:nearest
  const kind=site?.kind||hinterland(g,d,p)
  if(!kind)return {reason:phrase('box.seek','Try a landmark or walk out into open country, clear of roads and doors.')}
  const key=site?place:hash('wild/'+d.key+'|'+kind,g.seedInt)
  if(g.trailBoxes?.pages.some(page=>page.key===key||dist2(page.origin.p,p)<spacing**2))
    return {reason:phrase('box.farther','Find a new landmark or field at least {n} m from your earlier starts.',{n:spacing})}
  const origin={p:p.slice(),y}
  const grid=tile(p[0])+' / '+tile(p[1])
  // An unnamed urban playground should use the street it actually
  // adjoins, not the forest biome underneath the entire town.
  const road=site&&!site.name&&g.space.road(p)
  const nearby=road&&road.d<=48&&road.feature.tags.name
  const city=site&&!site.name&&!nearby&&d.features.find(f=>f.tags['addr:city'])?.tags['addr:city']
  const local=nearby||d.village?.name||city||d.env?.name||g.town||g.seed
  const name=label(site?.name||local+' · '+grid)
  return {sheet:{key,kind,name,origin},landmark:!!site}
}
