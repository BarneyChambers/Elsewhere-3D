import {districtGuide,validDistrictStops} from '../../id/client/visited.js'

// Capture the actual simulation seat before waiting for the terrain or
// checkpoint. A replacement with the same role is a different reader.
// Shared room updates never carry a map. Give the owner only the subset
// of personal footprints confirmed by this survey and its return hints.
export function visibilityCompileRegions(seat){
  const {g,epoch,role}=seat
  return (reader,result)=>{
    if(reader!==seat||reader.g!==g||reader.epoch!==epoch||reader.role!==role||
       !reader.active||reader.travelling||!g||g.dead||g.mode!=='explore')return null
    const {book,here,guide}=result
    if(!validDistrictStops(book,g.seed))return null
    const roles=book.rows.map(row=>row.role)
    if(here!==null&&!roles.includes(here)||!districtGuide(guide,book.planKey,roles))return null
    const saved=g.districtStops
    if(roles.length&&(!validDistrictStops(saved,g.seed)||!book.rows.every(({role,at})=>
      saved.rows.some(row=>row.role===role&&at.every((n,i)=>n===row.at[i])))))return null
    return structuredClone({book,here,...guide&&{guide}})
  }
}
