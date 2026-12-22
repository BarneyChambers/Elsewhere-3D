// All four volumes share the same order and selection state.
export function albumTabs(active,formations,buildings){
  const tabs=[['volume:0','Mainland'],['volume:13','Outer Isles']]
  if(formations)tabs.push(['surveyCard','Landforms'])
  if(buildings)tabs.push(['buildingCard','Buildings'])
  return `<div class="tripSwitch tripVolumes" role="group" aria-label="Postcard collection">${tabs.map(([cmd,title])=>
    `<button data-do="${cmd}" aria-pressed="${cmd===active}">${title}</button>`).join('')}</div>`
}
