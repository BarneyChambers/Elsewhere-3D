// Solo rules. The first wave, resumed rounds, the menu and score
// validation all refer to the same limits. A site's capacity can be lower.
export const MAX_INFECTED=250,seriesLength=10
export const stage=number=>(number-1)%seriesLength+1
export const profiles={
  standard:{name:'Standard',hint:'Up to 250 from the first round. Normal speed.'},
  build:{name:'Build up',hint:'Start with up to 25. Add 25 each round to reach 250, then reset for the next set. Normal speed.'},
  practice:{name:'Practice',hint:'Up to 40 per round at 75% game speed. Four real seconds give three game seconds. Timers and scores use game time.'}
}
export const knownProfile=id=>typeof id==='string'&&Object.hasOwn(profiles,id)
export const profileName=r=>knownProfile(r.profile)?profiles[r.profile].name:profiles.standard.name
export const waveLimit=(profile,number)=>profile==='practice'?40:profile==='build'?25*stage(number):MAX_INFECTED
export function pointLimit(profile,clears){
  if(profile!=='build')return 2*clears*waveLimit(profile,1)
  const n=clears%seriesLength
  return 25*(Math.floor(clears/seriesLength)*seriesLength*(seriesLength+1)+n*(n+1))
}

// A fall can be pruned before the crowd records the kill. Only reconcile
// a short roster when its original IDs and kill list agree on every gap.
// Older or hand-authored populations do not identify individuals this way.
export function missingPursuers(s){
  const r=s.round
  if(!r.series||!r.origin||r.cleared||r.remaining!==undefined||!s.killed||
    !Number.isSafeInteger(r.size)||r.size>MAX_INFECTED||s.enemies.length>=r.size)return
  const ids=new Set()
  for(let i=0;i<r.size;i++)ids.add('wave/'+r.origin+'/'+i)
  let living=0
  for(const z of s.enemies){
    if(!ids.delete(z?.id))return
    if(z.hp>0)living++
  }
  const lost=[]
  for(const id of ids)if(!Object.hasOwn(s.killed,id))lost.push(id)
  if(lost.length+living+r.series.down<=r.size)return lost
}

export function remainingWave(s){
  const r=s.round
  if(r.remaining!==undefined)return r.remaining
  const lost=missingPursuers(s)
  if(!s.enemies.length)return lost?.length??r.size-(r.series?.down||0)
  return s.enemies.reduce((n,z)=>n+Number(z?.hp>0),lost?.length||0)
}

// A catalogue row can appear next to a replay of the same seed and town.
// Keep one short label, independent of the actor list and round history.
export function roundLabel(s){
  const r=s.round
  if(s.mode!=='horde'||!Number.isSafeInteger(r?.number)||!(r.size>0))return ''
  const points=r.series?.points
  const status=r.cleared?'cleared':Array.isArray(s.enemies)?remainingWave(s)+' left':'in progress'
  return profileName(r)+' · Round '+r.number+' · '+status+
    (Number.isSafeInteger(points)?' · '+points.toLocaleString('en')+' points':'')
}
