export const phases=['Foundation','Vertical slice','Alpha','Beta','Release','Support']
export const priorities=['P0','P1','P2','P3']
export const statuses=['Partial','Gap','Verify','Decision']
export const scopes=['Core','Conditional','Optional']
export const groups=[
  ['Direction & delivery','PRD CLR REL DAT'],
  ['Engineering','SAV ENG PRF GEO'],
  ['World & gameplay','WLD ENV MOV VEH INF CMB SRV BLD NPC MOD'],
  ['Presentation','ART ANM VFX AUD UX INP LOC'],
  ['Launch & operations','TOL QA PUB OPS']
]
export const category=i=>i.id.split('-')[0]
const searchText=text=>text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
export function catalogue(items){
  const index=new Map(items.map(i=>[i.id,i])),reverse=new Map(items.map(i=>[i.id,[]]))
  if(index.size!==items.length)throw Error('Duplicate audit ID')
  const categories=new Map(),references=new Map()
  const tracks=new Set(items.filter(i=>i.track).map(i=>searchText(i.track)))
  const stack=new Set(),resolved=new Set()
  function check(i){
    if(stack.has(i.id))throw Error('Circular dependency at '+i.id)
    if(resolved.has(i.id))return
    stack.add(i.id)
    for(const k of i.dependencies){
      if(!index.has(k))throw Error(i.id+' needs '+k)
      reverse.get(k).push(i.id)
      check(index.get(k))
    }
    stack.delete(i.id)
    resolved.add(i.id)
  }
  for(const i of items){
    check(i)
    categories.set(category(i),i.category)
    references.set(i.id,searchText(Object.values(i).join(' ')))
  }
  const bucket=new Set(groups.flatMap(g=>g[1].split(' ')))
  for(const k of categories.keys())if(!bucket.has(k))throw Error('Missing category '+k)
  function select(filters={},checked=new Set(),sort='priority'){
    const words=searchText(filters.search||'').split(' ').filter(Boolean)
    // A ticket number alone opens that ticket. Dependencies and evidence
    // often contain the same number and still participate in text searches.
    const ticket=words.join('-').toUpperCase()
    const exact=index.has(ticket)
    // A named track groups related tasks even when another audit mentions the same words.
    const track=words.join(' ')
    return items.filter(i=>{
      if(exact&&i.id!==ticket)return false
      if(tracks.has(track)&&searchText(i.track||'')!==track)return false
      if(filters.area&&category(i)!==filters.area)return false
      for(const key of ['status','priority','phase','scope','owner'])if(filters[key]&&i[key]!==filters[key])return false
      if(filters.review&&checked.has(i.id)!==(filters.review==='Reviewed'))return false
      if(filters.updates&&!filters.updates.has(i.id))return false
      return words.every(w=>references.get(i.id).includes(w))
    }).sort((a,b)=>{
      const phase=phases.indexOf(a.phase)-phases.indexOf(b.phase)
      const priority=priorities.indexOf(a.priority)-priorities.indexOf(b.priority)
      if(sort==='phase')return phase||priority
      if(sort==='category')return a.category.localeCompare(b.category)||a.id.localeCompare(b.id)
      if(sort==='unlocks')return reverse.get(b.id).length-reverse.get(a.id).length||priority
      return priority||phase||a.dependencies.length-b.dependencies.length
    })
  }
  return {items,index,categories,reverse,select}
}
function field(value){
  let s=Array.isArray(value)?value.join(' | '):String(value??'')
  if(/^\s*[=+@-]/.test(s))s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
}
export const stages=['In progress','Queued','Playable']
export function visitLink(row){
  return row.postcard?'?postcard='+encodeURIComponent(row.postcard)+'&capture=off':''
}
export function featureList(rows,state='',search=''){
  const words=searchText(search).trim().split(/\s+/)
  return rows.filter(row=>{
    if(state&&state!==row.state)return false
    const {places,...fields}=row
    const names=Object.entries(places||{}).map(([name,hash])=>name+' '+new URLSearchParams(hash.slice(1)).get('seed'))
    if(row.geography)names.push('Geography '+String(row.geography).padStart(3,'0')+' Halcyon Postcard')
    const text=searchText([...Object.values(fields),...names].join(' '))
    return words.every(word=>text.includes(word))
  })
}
export function featureCsv(rows){
  const cols=['id','area','title','state','note','commit','places']
  return [cols.join(','),...rows.map(row=>{
    const places=Object.entries(row.places||{}).map(([label,hash])=>label+' '+hash)
    if(row.postcard)places.unshift('Postcard '+visitLink(row))
    return cols.map(key=>field(key==='places'?places:row[key])).join(',')
  })].join('\r\n')
}
export function csv(rows,checked,updates){
  const cols=['id','category','title','priority','phase','owner','status','scope','track','revision','evidence','gap','acceptance','dependencies','update','reviewed']
  return [cols.join(','),...rows.map(item=>{
    const record={revision:'0b28c92',...item,update:updates[item.id]?.[1],reviewed:checked.has(item.id)?'Yes':'No'}
    return cols.map(key=>field(record[key])).join(',')
  })].join('\r\n')
}

export function outfitRows(wardrobe,items){
  // Item registration attaches the profession ID and the in-game effect.
  const bonuses=new Map()
  for(const item of Object.values(items))if(item.exclusive){
    if(bonuses.has(item.exclusive))throw Error('Duplicate exclusive reward for '+item.exclusive)
    bonuses.set(item.exclusive,item)
  }
  return wardrobe.groups.flatMap(({name,near,outfits})=>outfits.map(o=>{
    const bonus=bonuses.get(o.id)
    if(o.rare?.name!==bonus?.name||bonus&&!bonus.note)throw Error('Check exclusive reward for '+o.id)
    const rare=bonus?{id:bonus.id,name:bonus.name,action:bonus.slot?'Equip':bonus.action,use:bonus.note}:null
    return {...o,group:name,near,lootIds:o.loot,loot:o.loot.map(id=>items[id].name),rare}
  }))
}
export function outfitFilter(rows,filter,query){
  const words=searchText(query).split(' ').filter(Boolean)
  return rows.filter(o=>{
    if(filter==='rare'&&!o.rare)return false
    if(filter&&filter!=='rare'&&filter!==o.group)return false
    if(!words.length)return true
    const text=searchText([o.id,o.role,o.clothing,o.group,o.near,...o.loot,...o.lootIds,
      o.rare?.id,o.rare?.name,o.rare?.action,o.rare?.use].join(' '))
    return words.every(w=>text.includes(w))
  })
}
export function outfitCsv(rows,weights){
  const columns=['ID','Role','Setting','Typical locations','Clothing','Rarity',...weights.map(p=>'Drop '+p+'%'),
    'Guaranteed exclusive','Action','Effect','Status',...weights.map(p=>'Drop ID '+p+'%'),'Exclusive ID']
  return [columns.join(','),...rows.map(o=>[
    o.id,o.role,o.group,o.near,o.clothing,o.rare?'Super rare':'Regular',...o.loot,
    o.rare?.name,o.rare?.action,o.rare?.use,'Implemented',...o.lootIds,o.rare?.id
  ].map(field).join(','))].join('\r\n')
}
