const sameList=(list,expected)=>Array.isArray(list)&&Array.isArray(expected)&&list.length===expected.length&&
  expected.every((value,i)=>value===list[i])

// Read the accepted request alongside the bound reservation. The original
// survey owns distances and headings. A retry may confirm them but must
// never replace either the address or the saved approach with a new guess.
export function secondaryCompileRegions(row,outcome,view=null){
  const mismatch=field=>({ok:false,next:row,events:[],reason:'binding_conflict',receipt:{field}})
  const r=outcome?.receipt,d=r?.destination,source=row?.destination,hint=row?.returnHint
  if(!source||!hint||outcome?.ok!==true||outcome.reason!==null||!d||
     r.planKey!==row.planKey||r.region!==row.region||r.language!==row.language||
     r.county!==row.county||r.width!==row.width||r.eligible!==true||
     row.reservationEligible!==true||row.travelEligible!==false||
     !sameList(r.route,row.route)||!sameList(r.requiredExtension,row.requiredExtension))
    return mismatch('outcome')
  const keys=['role','siteId','progressKey','settlement','countyFunction','cell','level','surface']
  if(d.planKey!==row.planKey||keys.some(key=>d[key]!==source[key])||!sameList(d.at,source.at))
    return mismatch('outcome.destination')
  if(view!==null&&(view.region!==r.region||view.language!==r.language||view.county!==r.county||
     keys.some(key=>view[key]!==d[key])||!sameList(view.at,d.at)||view.width!==r.width||
     view.eligible!==r.eligible||view.travelEligible!==row.travelEligible||
     view.metres!==hint.metres||(view.road!==null)!==hint.road||
     !sameList(view.requiredExtension,r.requiredExtension)))return mismatch('view')
  const receipt={role:d.role,countyFunction:d.countyFunction,width:r.width,
    reservationEligible:r.eligible,travelEligible:row.travelEligible,
    heading:hint.heading,metres:hint.metres,road:hint.road}
  return {ok:true,next:row,events:[],reason:null,receipt}
}
