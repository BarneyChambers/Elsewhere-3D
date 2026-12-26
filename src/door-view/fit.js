import {add} from '../geo.js'
import {districtFor} from '../../Elsewhere/src/districts.js'

// A housing always belongs to a specific solid leaf. Store fronts, metal
// grilles, ventilators and specialist service doors have different panels.
// Only the lead leaf of an apartment door carries the moving barrel.
const lining={
  brick:'brick',stone:'stone',timber:'timber',glass:'glass',panel:'panel',
  lantern:'lantern',gallery:'gallery',tile:'tile',court:'court',veranda:'veranda'
}
export function viewerDesign(room,f){
  if(room?.type!=='home'||room.hall||room.ghost||room.military||room.metro||room.store||room.office||
    f.roller||f.metro||f.military||f.store)return
  if(f.pocket){
    if(f.room!==room.id||f.role!=='apartment'&&f.role!=='studioApartment')return
  }else{
    if(room.level||room.id!==f.id||f.kind!=='home'||f.w!==1.42||f.tier==null||
      f.venueLeaf||f.farmLeaf||f.shopfront||f.entrance==='grille'||f.entrance==='louver'||
      f.tags?.military||f.tags?.building==='military')return
  }
  return Object.hasOwn(lining,room.architecture)?lining[room.architecture]:'brick'
}

export const barrelHeight=1.548
export function viewerCentre(f,design){
  // Match the overlap and the two separate runners in pocketLeaf.
  const pair=f.pocket&&f.leaves===2
  // Keep the bore clear of the existing centre ring on courtyard
  // entrances and of the knocker on a six-panel cottage leaf.
  const ring=!f.pocket&&(design==='court'||f.shireLeaf?.startsWith('shire/six/'))
  const offset=pair?(f.w-(f.w+.04)*.5)*.5:ring?.335:0
  return {offset,z:pair?.023:0}
}

export function viewerHeight(f,design){
  if(f.pocket)return barrelHeight
  // On a lane house the two old brass bosses run up either side
  // of the centre rail. Leave room to swing the dust cap past them.
  if(f.tags&&districtFor(f.tags)?.district==='lilong')return 1.656
  return design==='court'?1.56:barrelHeight
}

export function viewerAxis(f,design){
  const {offset,z}=viewerCentre(f,design)
  const p=add(f.p,f.u,offset)
  return {p,out:f.out,y:f.y+viewerHeight(f,design),
    eye:add(p,f.out,z+(f.pocket?.036:.074)),
    inside:add(p,f.out,-.22),beyond:add(p,f.out,.23)}
}
