import {keyText} from './control-labels.js'
import {dist,dist2,hash,readableDistance,roll,tileAt} from './geo.js'
import {domestic,populate,species} from './habitats.js'
import {homeMeadow} from './shire-herds.js'
import {button,esc} from './icons.js'

// Ambient herds use unsigned 32-bit IDs. A family has a permanent tag in
// a disjoint range, still within the existing ten-digit daily care keys.
const firstTag=2**32,limit=64
const young={sheep:'Lamb',pig:'Piglet','dairy-cow':'Calf'}
export const pasture=a=>a.sector??tileAt(a.home||a.p)
const trait=a=>a.family?.trait??(roll(a.id,73)<.5?'Calm':'Early')
const tag=id=>'#'+id.toString(36).toUpperCase()
const frame=size=>size<.96?'Small':size>1.01?'Large':'Medium'
export const juvenile=(g,a)=>a.family&&a.family.mature>g.day
export function herdName(g,a){
  return (juvenile(g,a)?young[a.kind]:species[a.kind].label)+(a.family?' '+tag(a.id):'')
}

export function validFamilies(rows){
  if(!Array.isArray(rows)||rows.length>limit)return false
  const ids=new Set(),births=new Map(),validId=id=>Number.isSafeInteger(id)&&id>=0&&id<firstTag*2
  return rows.every(r=>{
    if(!r||!validId(r.id)||r.id<firstTag||ids.has(r.id)||!domestic(r.kind)||
      !Array.isArray(r.parents)||r.parents.length!==2||!r.parents.every(validId)||r.parents[0]>=r.parents[1]||
      r.parents.includes(r.id)||!Array.isArray(r.home)||r.home.length!==2||
      !r.home.every(n=>Number.isFinite(n)&&Math.abs(n)<2**39)||tileAt(r.home)!==r.sector||
      !Number.isSafeInteger(r.born)||r.born<2||!Number.isSafeInteger(r.mature)||
      r.mature<=r.born||r.mature>r.born+(r.trait==='Early'?2:3)||!['Calm','Early'].includes(r.trait)||
      !Number.isFinite(r.size)||r.size<.85||r.size>1.1||!Array.isArray(r.tint)||r.tint.length!==3||
      !r.tint.every(n=>Number.isFinite(n)&&n>=.65&&n<=1.25))return false
    const days=births.get(r.sector)||new Set()
    if(days.size>=4||days.has(r.born))return false
    births.set(r.sector,days.add(r.born))
    ids.add(r.id)
    return true
  })
}

function nearby(g){
  if(g.flight||g.driving||g.pilot||g.helm||g.trainTrip||g.board||g.swimming||g.air||g.dead||g.health<=0||g.benchmark)return []
  return g.wildlife.animals.filter(a=>domestic(a.kind)&&!a.down&&!a.alert&&!juvenile(g,a)&&
    Math.abs(g.y-a.y)<3&&dist2(a.p,g.p)<=18**2&&g.space.get(a.p)&&
    g.space.cast(g.p,g.y+1.2,a.p,a.y+species[a.kind].focus*a.size,.02)>.98)
    .sort((a,b)=>a.id-b.id)
}
function related(a,b){
  const left=a.family?.parents||[],right=b.family?.parents||[]
  return left.includes(b.id)||right.includes(a.id)||left.some(id=>right.includes(id))
}
const fed=(g,a)=>g.livestock.day===g.day&&g.livestock.ids[a.id]
function pairs(g,adults){
  const choices=[]
  for(const a of adults)for(const b of adults){
    if(a.id>=b.id||a.kind!==b.kind||pasture(a)!==pasture(b)||related(a,b))continue
    const sector=pasture(a),key='pair/'+a.id+'/'+b.id
    const local=g.livestock.families.filter(row=>row.sector===sector)
    const reason=g.livestock.families.length>=limit?'Herd book full':
      local.length>=4?'Four animals already raised here':
      local.some(row=>row.born>g.day)?'A birth is due here':
      !fed(g,a)||!fed(g,b)?'Feed both today':
      g.livestock.pastures[sector]!==g.day?'Water this pasture today':
      !g.bag.cloth||!g.bag.thread?'Bring cloth and twine':''
    choices.push({a,b,sector,key,reason})
  }
  return choices
}

export function herdAction(g,command){
  if(g.dead||g.health<=0||g.benchmark||g.trainTrip)return false
  const rows=g.livestock.families
  const marked=rows.find(r=>command==='locate/'+r.id)
  if(marked){
    g.marker=marked.home.slice();g.route=null
    g.message('Pasture marked · Check the local map')
    return true
  }
  // Resolve both parents again. A stale button must not select replacements
  // after a return trip, or spend materials twice in one pasture.
  const pair=pairs(g,nearby(g)).find(p=>p.key===command)
  if(!pair||pair.reason){g.message(pair?.reason||'Move closer to both animals');return false}
  const {a,b,sector}=pair,born=g.day+1,kind=a.kind
  const id=firstTag+hash('herd/'+sector+'/'+born+'/'+command,g.seedInt)
  const [build,coat]=roll(id,1)<.5?[a,b]:[b,a]
  const habit=trait(roll(id,2)<.5?a:b)
  const row={id,parents:[a.id,b.id],sector,home:(a.family?.home||a.home).slice(),kind,born,mature:born+(habit==='Early'?2:3),
    size:build.family?.size??build.size,tint:coat.tint.slice(),trait:habit}
  if(!validFamilies([...rows,row])||!g.exchange({cloth:-1,thread:-1}))return false
  rows.push(row)
  const text=young[kind]+' '+tag(id)+' expected on Day '+born
  g.log(text+' · '+tag(a.id)+' and '+tag(b.id))
  g.message(text);g.sound('craft')
  return true
}

// The saved dates are authoritative even if the entire interval was spent
// off-sector. Normal placement keeps the family on dry, accessible ground.
export function streamFamilies(g,animals,capacity){
  for(const row of g.livestock?.families||[]){
    if(row.born>g.day)continue
    let a=animals.find(a=>a.id===row.id)
    if(a?.down)continue
    if(!a){
      const sector=g.space.sectors.get(row.sector)
      if(!sector||dist2(g.p,row.home)>198**2)continue
      const n=animals.length
      // Give a nearby resident priority over distant ambient wildlife.
      // Never displace a cared-for animal or remove anything until a safe
      // placement has actually succeeded.
      let replace=-1
      if(n>=capacity){
        let far=Math.max(42**2,dist2(g.p,row.home))
        for(let i=0;i<n;i++){
          const other=animals[i],d=dist2(g.p,other.p)
          if(d<=far||other.family||other.down||other.stay>0||other.alert||
            g.livestock.day===g.day&&(g.livestock.ids[other.id]||g.livestock.hurt[other.id]))continue
          replace=i;far=d
        }
        if(replace<0)continue
      }
      // A narrow paddock or a new shelter can obstruct the first ten choices.
      const meadow=row.kind!=='pig'&&homeMeadow(sector,row.home)
      for(let attempt=0;attempt<3&&animals.length===n;attempt++){
        const key=attempt?hash('pen/'+attempt,row.id):row.id
        populate(g.space,sector,{kind:row.kind,n:1,p:row.home,key,meadow},animals,n+1)
      }
      a=animals[n]
      if(!a)continue
      if(replace>=0)animals.splice(replace,1)
      a.id=row.id;a.family=row;a.tint=row.tint.slice()
    }
    const progress=Math.min(1,(g.day-row.born)/(row.mature-row.born))
    a.size=row.size*(.57+.43*progress)
    a.radius=species[row.kind].radius*a.size
  }
}

export function herdPanel(g){
  const rows=g.livestock.families,adults=nearby(g)
  const list=adults.map(a=>'<div class="setting"><span>'+herdName(g,a)+(a.family?'':' '+tag(a.id))+
    ' · '+Math.round(dist(g.p,a.p))+' m</span><b>'+frame(a.size)+' · '+trait(a)+(fed(g,a)?' · Fed':'')+'</b></div>').join('')
  const options=pairs(g,adults).map(({a,b,key,reason})=>'<div class="setting"><span>'+tag(a.id)+' + '+tag(b.id)+'</span>'+
    (reason?'<b>'+esc(reason)+'</b>':button('herd:'+key,'Breed · 1 cloth + 1 twine','craft'))+'</div>').join('')
  const history=rows.slice().reverse().map(r=>{
    const due=g.day<r.born,adult=g.day>=r.mature
    const when=due?'Due Day '+r.born:adult?'Adult':'Matures on Day '+r.mature
    return '<div class="setting"><div><strong>'+(adult?species[r.kind].label:young[r.kind])+' '+tag(r.id)+' · '+when+
      '</strong><p class="note">'+r.parents.map(tag).join(' + ')+' · '+frame(r.size)+' · '+r.trait+'</p></div>'+
      button('herd:locate/'+r.id,readableDistance(dist(g.p,r.home)),'pin')+'</div>'
  }).join('')
  return '<h3>Pasture care</h3><p class="note">Crouch near two unrelated adults of the same kind in one pasture. Use '+keyText('use')+' to feed each, then '+keyText('use')+' again to water the pasture. Stand within 18 m of both. One birth per pasture each day, up to four residents.</p>'+
    (list||'<p>No calm adult livestock in sight.</p>')+options+
    '<hr class="rule"><h3>Families</h3><p class="note">One parent passes on frame size and the other coat colour. Calm animals let you closer. Early animals mature a day sooner. Feed young with '+keyText('use')+' to speed growth. Only adults give produce.</p>'+
    (history||'<p>No births recorded yet.</p>')
}
