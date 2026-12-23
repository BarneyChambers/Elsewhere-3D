// All volumes share the same order and selection state.
export function albumTabs(active,formations,buildings,districts){
  const tabs=[['volume:0','Mainland'],['volume:13','Outer Isles']]
  if(formations)tabs.push(['surveyCard','Landforms'])
  if(buildings)tabs.push(['buildingCard','Buildings'])
  if(districts)tabs.push(['districtCard','Districts'])
  return `<div class="tripSwitch tripVolumes" role="group" aria-label="Postcard collection">${tabs.map(([cmd,title])=>
    `<button data-do="${cmd}" aria-pressed="${cmd===active}">${title}</button>`).join('')}</div>`
}
