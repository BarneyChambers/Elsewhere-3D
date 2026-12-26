const pair=n=>String(n).padStart(2,'0')

// Browser-local wall time belongs to the checkpoint. The survivor's day
// and time describe the simulated world and can differ by many days.
export function localStamp(at){
  if(!Number.isSafeInteger(at)||at<=0||at>8.64e15)return 'Undated save'
  const date=new Date(at)
  const day=[date.getFullYear(),pair(date.getMonth()+1),pair(date.getDate())].join('-')
  const time=[date.getHours(),date.getMinutes(),date.getSeconds()].map(pair).join(':')
  return day+' '+time+' local'
}

export function saveReference(record,short=false){
  // Older catalogue rows store the copy identifier only in the key.
  // Complete survivor files have their own validated slot and savedAt.
  let slot=record.slot
  if(!slot&&!record.format&&typeof record.id==='string'){
    try{slot=JSON.parse(record.id)?.[3]}catch{}
  }
  if(typeof slot==='string'&&/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(slot))return 'Copy '+(short?slot.slice(0,8):slot)
  return Number.isSafeInteger(record.nonce)?'Run '+record.nonce:''
}

// Older saves record the nearest street, even if the player was swimming
// alongside it. Give those players a choice on the changed-map screen.
export function bankChoice(s){
  return !!(s&&typeof s.street==='string'&&s.street.trim()&&!s.swimming&&
    (!s.floor||typeof s.floor.id==='string'&&/\/bridge\/\d+$/.test(s.floor.id)&&Number.isFinite(s.floor.y))&&
    !s.support&&!s.flight&&!s.pilot&&!s.helm&&!s.driving)
}

export function checkpointName(record){
  const at=record.savedAt??(record.format?undefined:record.at)
  return [saveReference(record),localStamp(at)].filter(Boolean).join(' · ')
}

// Two copies with the same date, health and world time may differ only by
// a transfer. Pick the same detail for every page of the comparison. Never
// show internal container IDs or the contents of private notes.
export function checkpointDifference(choices,index,items){
  const states=choices.map(c=>c.saved)
  const supplies=(stores,label)=>{
    for(const bag of stores)for(const id in bag){
      if(stores.some(s=>s[id]!==bag[id])&&stores.every(s=>Number.isSafeInteger(s[id]??0)))
        return label+' · '+(items[id]?.name||'Legacy item')+' × '+(stores[index][id]??0)
    }
  }
  const pack=supplies(states.map(s=>s.bag),'Pack')
  if(pack)return pack
  for(const [field,label] of [['searched','Searched'],['crafted','Crafted'],['built','Built']]){
    const n=states[index].stats[field]
    if(states.some(s=>s.stats[field]!==n))return label+' · '+n
  }
  const stored=states.map(({cache})=>{
    const totals=Object.create(null)
    for(const key in cache)for(const id in cache[key])totals[id]=(totals[id]??0)+cache[key][id]
    return totals
  })
  return supplies(stored,'Saved containers')
}

export function worldTime({clock}){
  if(!Number.isFinite(clock))return ''
  const minutes=Math.floor(clock)
  return 'Day '+(1+Math.floor(minutes/1440))+' · '+pair(Math.floor(minutes/60)%24)+':'+pair(minutes%60)
}

// Ignore directory components even if a file picker exposes a path.
export function importName(file){
  return file.name?.split(/[\\/]/).pop()||'Selected file'
}
