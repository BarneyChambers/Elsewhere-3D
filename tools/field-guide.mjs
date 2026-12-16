// The same seed, map features, pictures and starting saves as the two apps.
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {World} from '../Elsewhere/src/world.js'
import {fallNames} from '../Elsewhere/src/falls.js'
import {campusWalk} from '../Elsewhere/src/university.js'
import {contains,dist,segDist2} from '../Elsewhere/src/math.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {postcards} from '../src/postcards.js'
import {esc} from '../src/icons.js'
import {compile} from './build.mjs'
import {formationCards} from './formation-guide.mjs'
import {sectionArt} from '../src/formation-cards.js'

const root=fileURLToPath(new URL('..',import.meta.url))
const read=p=>readFileSync(resolve(root,p),'utf8').replaceAll('\r\n','\n')
const data=p=>readFileSync(resolve(root,p)).toString('base64')
const fonts=[['Slab','alfa-slab-one',400],['Barlow','barlow-condensed',600],['Mono','ibm-plex-mono',500]]
const seed='Halcyon'
const game='Elsewhere%203D.html'
const map='Elsewhere.html'
const destination=f=>f.transit?.kind||f.karst?.kind||f.delta?.kind||(f.split?'split':null)

export function fieldTrip(){
  const w=new World(seed)
  const city=w.levelDestinations(),land=w.landformDestinations()
  const sites={}
  for(const [tour,rows] of [['levels',city],['landforms',land]])for(const a of rows){
    const kind=destination(a.feature)
    if(kind && !sites[kind])sites[kind]={...a,tour}
  }
  const byStart={wickhaven:'station',uphill:'split',upper:'viaduct',ponor:'swallow',flats:'marsh',sands:'barrier'}
  const cards={}
  for(const [id,kind] of Object.entries(byStart)){
    const item=postcards.find(c=>c.id===id)
    const start=JSON.parse(read('assets/postcards/'+id+'.json'))
    const site=sites[kind]
    // The marsh starts on the dry bank beside the channel, away from the
    // centre of the island. The other starts are at a door, ramp or shore.
    if(!item||!site||start.seed!==seed||
      !(Math.hypot(start.p[0]-site.p[0],start.p[1]-site.p[1])<(kind==='marsh'?130:26)))
      throw Error('Review the '+id+' Postcard against the current atlas before shipping the guide.')
    cards[id]={...item,site}
  }
  const port=w.containerPort(),campus=w.university(),berth=port.main
  const library=campus.buildings.find(f=>f.campus.role==='library')
  const covered=campus.paths.find(f=>f.tags.name==='Library Arcade')
  const places=new Map(w.infrastructureDestinations().map(a=>[a.feature.id,{...a,tour:'infrastructure'}]))
  for(const a of w.heritageDestinations())places.set(a.feature.id,{...a,tour:'heritage'})
  const beside=(p,f,r)=>f.p.some((q,i)=>segDist2(p,q,f.p.at(i-1))<r*r&&(i||f.kind==='area'))
  const yard=p=>contains(p,berth.deck.p)
  const add=(id,f,inside)=>{
    const site=places.get(f.id),item=postcards.find(c=>c.id===id)
    const start=JSON.parse(read('assets/postcards/'+id+'.json'))
    if(!site||!item||start.seed!==seed||!inside(start.p))throw Error('Check the '+id+' starting position and map link.')
    cards[id]={...item,site}
  }
  add('trader',port.ship,p=>yard(p)&&beside(p,port.ship,55))
  add('gantry',berth.berth,p=>yard(p)&&berth.cranes.some(f=>dist(p,f.p[0])<75))
  add('siding',port.rail.bore,p=>yard(p)&&beside(p,port.rail.link,8))
  add('quad',campus.courts[0],p=>contains(p,campus.courts[0].p))
  add('colonnade',covered,p=>beside(p,covered,.1))
  add('library',library,p=>dist(p,library.campus.door)<4)
  sites.harbour=places.get(port.entry.id)
  sites.university=places.get(campus.zone.id)
  const dam=w.hydroStation(),l=w.lowlands(),abbey=w.monastery(),town=w.ghostTown()
  const near=(f,m)=>p=>dist(p,places.get(f.id).p)<m
  add('crest',dam.dam,p=>beside(p,dam.crossing,3))
  add('mill',l.mill,near(l.mill,25))
  add('waterbus',l.stops[0].stop,near(l.stops[0].stop,1))
  add('fish',l.market,near(l.market,2))
  add('abbey',abbey.entry,near(abbey.entry,3))
  add('hauty',town.mill,near(town.mill,9))
  for(const site of land.filter(a=>a.feature.fall)){
    const f=site.feature,{type,pool,radius}=f.fall
    places.set(f.id,{...site,tour:'landforms'})
    add(type,f,p=>dist(p,pool)>radius&&dist(p,pool)-radius<21)
  }
  const canyonCards={slot:{trail:'bend',floor:'narrows',lookout:'slotrim'},
    gorge:{lookout:'gorge',terrace:'terrace',bank:'riverbank'}}
  for(const site of land.filter(a=>a.feature.canyon)){
    const f=site.feature,{kind,part}=f.canyon
    places.set(f.id,{...site,tour:'landforms'})
    add(canyonCards[kind][part],f,near(f,1))
  }
  for(const plot of w.utilityDistrict().plots)add(plot.code,plot.lot,near(plot.lot,.1))
  for(const site of w.waterscapeDestinations()){
    const f=site.feature,{code}=f.waterscape
    places.set(f.id,{...site,tour:'landforms'})
    add(code==='flats'?'creeks':code,f,near(f,.1))
  }
  for(const site of w.islandDestinations()){
    const f=site.feature
    places.set(f.id,{...site,tour:'isles'})
    add(f.isle.slug,f,near(f,.1))
  }
  const more={pool:dam.pool,catwalk:dam.catwalk,hall:dam.hall,pump:l.pump,fields:l.region,drain:l.reach,
    quarter:l.town,circuit:l.waterbus,beacon:l.beacon,church:abbey.church,cell:abbey.cell,lookout:abbey.lookout,
    store:town.store,loading:town.loading,pit:town.pit}
  for(const [key,f] of Object.entries(more)){
    sites[key]=places.get(f.id)
    if(!sites[key])throw Error('Missing the '+key+' destination for '+f.id)
  }
  const landings=l.stops.map(s=>({...places.get(s.stop.id),at:s.metres}))
  const survey={head:dam.head,field:l.field,circuit:l.waterbus.polder.metres,steps:abbey.steps,
    length:abbey.distance,rise:abbey.rise,closed:town.closed,empty:town.empty}
  const mainWalk=Math.round(campusWalk(campus,library).metres)
  const stops=sites.station.feature.transit.stops.map(s=>({
    tour:'levels',name:s.name,p:s.entry,z:18.8,feature:{id:s.id},at:s.at
  }))
  return {cards,sites,stops,mainWalk,landings,survey}
}

export function mapLink({tour,p,z,feature}){
  return map+'#'+new URLSearchParams({seed,x:p[0].toFixed(2),y:p[1].toFixed(2),z,tour,feature:feature.id})
}
const photo=(name,alt)=>`<img src="data:image/webp;base64,${data('assets/'+name+'.webp')}" alt="${esc(alt)}">`
const play=(id,label='Open in 3D')=>`<a class="play" href="${game}?postcard=${id}&amp;capture=off"><svg aria-hidden="true" width="12" height="14" viewBox="0 0 12 14"><path d="M1 1L11 7 1 13Z" fill="currentColor"/></svg>${esc(label)}</a>`
const locate=(site,label='See on map')=>`<a class="find" href="${esc(mapLink(site))}">${esc(label)} <span aria-hidden="true">↗</span></a>`
const hint=(label,site,content)=>`<a class="inset" href="${esc(mapLink(site))}"><strong>${esc(label)} ↗</strong><span>${content}</span></a>`

export function fieldGuide(trip=fieldTrip()){
  const {cards,sites,stops,landings,survey}=trip
  const surveys=formationCards()
  const headings=Array.from(new Set(surveys.map(t=>t.heading)))
  const sections=headings.map(heading=>{
    const group=surveys.filter(t=>t.heading===heading).map(c=>{
      const params=new URLSearchParams({seed:c.seed,x:c.centre[0],y:c.centre[1],z:16,tour:'geomorphology',feature:c.id})
      const visit=game+'?capture=off&formation='+encodeURIComponent(c.model)
      return `<article id="form-${c.model}"><figure>${sectionArt(c)}</figure>
        <div class="notes"><p class="eyebrow">${esc(c.seed)} · ${c.centre.join(', ')} m</p>
        <h3>${esc(c.title)}</h3><p>${esc(c.text)} ${esc(c.change)}</p>
        <div class="actions"><a class="play" href="${esc(visit)}">Postcard in 3D</a>
        <a class="find" href="${map}#${esc(params)}">Atlas section ↗</a></div></div></article>`
    }).join('')
    return `<section class="surveyChapter"><div class="heading"><h3>${esc(heading)}</h3></div><div class="pair">${group}</div></section>`
  }).join('')
  const fontCSS=fonts.map(([name,font,weight])=>`@font-face{font-family:${name};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${data('node_modules/@fontsource/'+font+'/files/'+font+'-latin-'+weight+'-normal.woff2')}) format('woff2')}`).join('\n')
  const licences=fonts.map(([,font])=>font+'\n'+read('node_modules/@fontsource/'+font+'/LICENSE')).join('\n\n')
  const station=cards.wickhaven.site.feature.transit
  const stopList=line=>line.map((s,i)=>`<li><a href="${esc(mapLink(s))}"><b>${esc(s.name)}</b><span>${i?((s.at-line[0].at)/1000).toFixed(2)+' km':'Board here'}</span></a></li>`).join('')
  function chapter(id,no,label,alt,body,extra=''){
    const card=cards[id]
    return `<article id="${id}" aria-labelledby="title-${id}"><figure>${photo('postcards/'+id,alt)}<figcaption>${no}</figcaption></figure>
    <div class="notes"><p class="eyebrow">${esc(label)}</p><h3 id="title-${id}">${esc(card.title)}</h3><p>${body}</p>
    <div class="actions">${play(id)}${locate(card.site)}</div>${extra}</div></article>`
  }
  const falls=Object.keys(fallNames).map((id,i)=>{
    const {site,body}=cards[id],{head,tail,width,steps}=site.feature.fall
    const measures=`${Math.round(head-tail)} m drop · ${steps.at(-1)[0].toFixed(1)} m run · ${width.toFixed(1)} m wide at the lip`
    return chapter(id,String(19+i),fallNames[id],fallNames[id]+' at '+site.name+', illustrated with the terrain and water meshes from the game.',
      `<bdi>${esc(site.name)}</bdi> · ${measures}<br>${esc(body)}`)
  }).join('')
  const canyonStart=(id,no,label)=>{
    const {site,body}=cards[id],f=site.feature
    return chapter(id,no,label,label+' at '+site.feature.canyon.name+', illustrated with the game terrain.',
      `<bdi>${esc(f.canyon.name)}</bdi> · ${Number(f.tags.ele).toLocaleString('en-GB')} m above sea level<br>${esc(body)}`)
  }
  const works=postcards.filter(item=>item.shelf===9||item.shelf===10).map(({id,body},i)=>{
    const {name,description}=cards[id].site
    return chapter(id,String(i+31),name,name+' on Utilities Way. '+description,esc(body))
  }).join('')
  const banks=postcards.filter(item=>item.shelf===11||item.shelf===12).map(({id,body},i)=>{
    const {name,description}=cards[id].site
    return chapter(id,String(i+41),name,name+'. '+description,esc(body))
  }).join('')
  const groups=new Map()
  for(const item of postcards.filter(item=>item.feature)){
    const {site}=cards[item.id]
    if(!groups.has(site.group))groups.set(site.group,[])
    groups.get(site.group).push(item)
  }
  const index=Array.from(groups.keys(),(name,i)=>`<a target="_self" href="#isles-${i}">${esc(name)}</a>`).join('')
  let n=49
  const isles=Array.from(groups,([name,items],i)=>{
    const first=n
    const chapters=items.map(({id,body,hint,feature})=>chapter(id,String(n++),name+' · '+String(feature).padStart(3,'0'),
      name+'. '+body,esc(body)+'<br><em>'+esc(hint)+'</em>')).join('')
    return `<section><div class="heading"><h2 id="isles-${i}">${esc(name)}</h2><span>${first} — ${n-1}</span></div>
      <div class="pair">${chapters}</div>
      <a target="_self" class="find" href="#outer-isles">Back to the islands ↑</a></section>`
  }).join('')
  const slot=cards.narrows.site.feature.canyon,gorge=cards.gorge.site.feature.canyon
  const route=station.stops
  const stairs=sites.split.feature.split
  const road=sites.viaduct.feature.transit
  const last=esc(route.at(-1).name)
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>High &amp; low · Elsewhere field guide</title>
<base target="_blank">
<style>${fontCSS}
${read('tools/field-guide.css')}</style></head>
<body><header>
  <div class="brand"><svg width="38" height="35" viewBox="0 0 40 36" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"><path d="M2 29 15 6 23 20 29 10 38 29Z"/><path d="M9 29 17 17 23 26 29 20 35 29"/></g><circle cx="32" cy="4" r="3" fill="#cd6f35"/></svg>Elsewhere</div>
  <nav aria-label="Applications"><a href="${map}">Atlas ↗</a><a href="${game}?capture=off">Elsewhere 3D ↗</a></nav>
</header>
<main>
  <section class="mast" aria-labelledby="title">
    <div class="intro">
      <p class="eyebrow">Field guide &nbsp; / &nbsp; ${seed}</p>
      <h1 id="title">High <em>&amp;</em> low</h1>
      <p>Ride above Northwick, follow the canals beneath the bridges or walk between the walls of Niederstadt Narrows. Choose from ${Object.keys(cards).length} places to start exploring.</p>
      <div class="actions">${play('wickhaven','Start at '+station.name)}${locate(sites.station,'Station map')}</div>
    </div>
    <figure>${photo('postcards/wickhaven','A suspended train passes the platform at Wickhaven.')}<figcaption>01 &nbsp; / &nbsp; The hanging train</figcaption></figure>
  </section>
  <nav class="contents" aria-label="Field trips">
    <a target="_self" href="#survey">Geomorphology</a>
    <a target="_self" href="#city">City levels</a><a target="_self" href="#land">Rock to sea</a>
    <a target="_self" href="#port">Millham port</a><a target="_self" href="#campus">University</a>
    <a target="_self" href="#works">Waterworks</a><a target="_self" href="#canals">Canals</a>
    <a target="_self" href="#heritage">Heritage</a><a target="_self" href="#waterfalls">Waterfalls</a>
    <a target="_self" href="#canyons">Canyons</a><a target="_self" href="#utilities">Utilities Way</a><a target="_self" href="#shores">Rivers &amp; coasts</a><a target="_self" href="#outer-isles">Outer Isles</a>
  </nav>
  <section class="line" aria-label="S1 station maps">
    <div class="roundel">S1</div><ol>${stopList(stops)}</ol>
  </section>
  <aside class="instructions">
    <div><h2>Three levels at ${esc(station.name)}</h2>
      <p>Choose <b>Exploration</b> and <b>Start here</b> on the postcard. Press <kbd>E</kbd> at Lift A and choose <b>S1 platform</b>. Press <kbd>E</kbd> again, pick <b>${last}</b> and select <b>Ride S1</b>. Use <kbd>V</kbd> to change views and <kbd>R</kbd> to change speed.</p>
      <p>Each 3D visit starts a separate save. For a closer look at a station, open its name on the line above.</p>
    </div>
    <a class="below" href="${esc(mapLink(sites.arcade))}">${photo('guide/arcade','Gold guidance strip through the underground passage.')}
      <span><b>−1 &nbsp; Underground arcade ↗</b>Follow the gold line to lifts B and C. The side passage leads under the street to D.</span>
    </a>
  </aside>
  <section aria-labelledby="city">
    <div class="heading"><h2 id="city">The city in section</h2><span>02 — 03</span></div>
    <div class="pair">
    ${chapter('uphill','02',sites.split.name,'A walk-out garden and fenced vegetable beds above the road.',
      `Press <kbd>E</kbd> at the front door. Cross the internal stair and go out of the rear door. The second flight leads to herb beds ${(stairs.garden-stairs.front).toFixed(2)} m above the entrance.`)}
    ${chapter('upper','03','Northwick · Upper lane','The through lane rises above the side streets of Chapel Way.',
      `Take the centre ramp in the direction of the arrows. The lane rises ${road.raise.toFixed(2)} m in ${road.ramp} m. Use <kbd>U</kbd> in Exploration for a view of the traffic below.`)}
    </div>
  </section>
  <section aria-labelledby="land">
    <div class="heading"><h2 id="land">From rock to sea</h2><span>04 — 06</span></div>
    <div class="pair">
    ${chapter('ponor','04','Brookfield Beck','A stream flows into a dark opening in the limestone.',
      'The stream disappears under the limestone. Open the map to trace the flooded passage to its spring. The underground reach is closed to walkers.')}
    <div class="valley">
      <figure>${photo('guide/pinnacles','Limestone towers rising above woodland in the Brookfield valley.')}</figure>
      <div>${hint('Brookfield Pinnacle',sites.tower,'See the limestone valley in section.')}
      ${hint('Underground river',sites.conduit,'Choose Follow full river to trace the water.')}
      ${hint('Resurgence',sites.spring,'Find the open stream beyond the ridge.')}</div>
    </div>
    ${chapter('flats','05',sites.marsh.name,'Branching river channels through the salt marsh.',
      'Walk the edge of a marsh island between two tidal channels. In the '+locate(sites.delta,'delta diagram')+', choose a branch to see how much of the river it carries.')}
    ${chapter('sands','06',sites.barrier.name,'A long dune ridge between a lagoon and open water.',
      'Follow the dry dune crest to the beach. Look across the '+locate(sites.lagoon,'lagoon')+' to the salt marsh. Press <kbd>K</kbd> in Exploration to take a photograph.')}
    </div>
  </section>
  <section aria-labelledby="port">
    <div class="heading"><h2 id="port">A day on the docks</h2><span>07 — 09</span></div>
    <div class="pair">
    ${chapter('trader','07',cards.trader.site.name,'The white bridge and red gantries of a container ship alongside the quay.',
      `Start on the quay beside the stern. Look at the hull and press <kbd>L</kbd> for the cargo aboard. The ${locate(sites.harbour,'port plan')} counts ${sites.harbour.feature.port.count.toLocaleString('en-GB')} containers ashore, separately from the ship.`)}
    ${chapter('gantry','08','Berth B1','The truck lane runs under a line of orange gantries.',
      'Walk underneath the cranes and read their berth signs. Press <kbd>M</kbd> to locate the other quays. To see the whole harbour, press <kbd>U</kbd> in Exploration and climb with <kbd>Space</kbd>.')}
    ${chapter('siding','09','Millham freight yard','Wagons at the edge of the quay, below the stacks.',
      `Follow the wagons back to the rail shed. The map traces the ${(cards.siding.site.feature.port.metres/1000).toFixed(1)} km freight line under the port to its junction. The tunnel is closed to passengers.`)}
    <div class="valley">
      <figure>${photo('guide/approach','A wide view along the container rows to the end of the berth.')}</figure>
      <div>${hint('Millham Container Port',sites.harbour,'Compare the berths and find the customs walk.')}
      ${hint('Ship manifest',cards.trader.site,'Check the cargo loaded on Millham Trader.')}
      ${hint('Freight connection',cards.siding.site,'Inspect the rail junction and tunnel depth.')}</div>
    </div>
    </div>
  </section>
  <section aria-labelledby="campus">
    <div class="heading"><h2 id="campus">Northwick University</h2><span>10 — 12</span></div>
    <div class="pair">
    ${chapter('quad','10','Senate House','A red clock tower and stone portico across the lawn.',
      'Start on the grass facing the clock. Find the letter A on the portico and F on the lecture theatre next door. Open the '+locate(sites.university,'campus plan')+' to find the residences and sports grounds.')}
    <div class="valley">
      <figure>${photo('guide/gate','University Gate with the clock at the far end of the avenue.')}</figure>
      <div>${hint('Campus plan',sites.university,'Explore the two quads and twelve buildings.')}
      ${hint('Library Arcade',cards.colonnade.site,'Find the crossing halfway along the gallery.')}
      ${hint('Four ways to the library',cards.library.site,'Change the starting gate under Walk from.')}</div>
    </div>
    ${chapter('colonnade','11','The covered walk','Sandstone columns and lanterns along Library Arcade.',
      'Follow the lamps to the crossing under the middle arch. Turn towards the library or cross the grass to the matching arcade outside Earth Sciences.')}
    ${chapter('library','12','Building B','Bookshelves, reading chairs and windows facing the quad.',
      `Press <kbd>E</kbd> at the door and explore the reading rooms. Use <kbd>L</kbd> inside to compare walks from each gate. University Gate is ${trip.mainWalk} m from the door.`)}
    </div>
  </section>
  <section aria-labelledby="works">
    <div class="heading"><h2 id="works">Holding back the water</h2><span>13 — 14</span></div>
    <div class="pair">
    ${chapter('crest','13',cards.crest.site.name,'A blue gantry over three chutes between the reservoir and the river.',
      `Look down from the crest. The water in the ${locate(sites.pool,'reservoir')} stands ${survey.head.toFixed(1)} m above the tailwater. Follow the ${locate(sites.catwalk,'intake walk')} out over the lake, then take the road down to the ${locate(sites.hall,'turbine hall')}.`)}
    ${chapter('mill','14','Brierwood Polder','The sails of a drainage mill rising above the fields just inside the dyke.',
      `Start by the mill. Compare the sea beyond the dyke with the ${locate(sites.fields,'fields')} ${Math.abs(survey.field).toFixed(1)} m below sea level. Follow the ditches inland until they join the ${locate(sites.drain,'main drain')}.`)}
    <a class="below" href="${esc(mapLink(sites.pump))}">${photo('guide/drain','Water from the drainage channel reaches the red pump house.')}
      <span><b>Inside the pump house ↗</b>Find the buried outlet that crosses under the dyke.</span></a>
    <a class="below" href="${esc(mapLink(sites.quarter))}">${photo('guide/islands','Four islands and the canals between the rows of shops.')}
      <span><b>Across to the islands ↗</b>Trace the six canals between the quays and the open sea.</span></a>
    </div>
  </section>
  <section aria-labelledby="canals">
    <div class="heading"><h2 id="canals">Around the canal quarter</h2><span>15 — 16</span></div>
    <nav class="line" aria-label="W1 landing maps"><div class="roundel">W1</div><ol>${stopList(landings)}</ol></nav>
    <div class="pair">
    ${chapter('waterbus','15',landings[0].name,'A blue roof over the boarding pontoon at West Gate.',
      `In Exploration, press <kbd>E</kbd>. Pick <b>${esc(landings.at(-1).name)}</b> and <b>Ride W1</b>. Use <kbd>V</kbd> to sit at the bow. The full ${locate(sites.circuit,'circuit')} back to West Gate measures ${(survey.circuit/1000).toFixed(2)} km.`)}
    ${chapter('fish','16',cards.fish.site.name,'The fish market across the quay from the landing.',
      `Press <kbd>E</kbd> to go inside. After a turn around the counters, cross the quay to the landing. Look east along the canal for the ${locate(sites.beacon,'harbour light')}.`)}
    </div>
  </section>
  <section aria-labelledby="heritage">
    <div class="heading"><h2 id="heritage">A cliff and a company town</h2><span>17 — 18</span></div>
    <div class="pair">
    ${chapter('abbey','17','Brookfield Abbey','Illustration of the abbey and its zigzag stone stair, rendered from the game geometry.',
      `Follow the path past the lodge, then turn right for the first of ${survey.steps} steps. The climb gains ${Math.round(survey.rise)} m in ${Math.round(survey.length)} m of walking. At the gate, look through the arch for the rose window.`)}
    <div class="valley">
      <figure>${photo('guide/cloister','The arcades and garden seen from the gate, illustrated with game meshes.')}</figure>
      <div>${hint('Abbey church',sites.church,'Cross the garden and enter beneath the rose window.')}
      ${hint('Valley lookout',sites.lookout,'Look back down the flights from the rim.')}
      ${hint('Hermitage',sites.cell,'Take the side stair to a smaller ledge.')}</div>
    </div>
    ${chapter('hauty','18',cards.hauty.site.name,'Illustration of the roofless kiln building, chimney and clay wagons from the game geometry.',
      `The kilns shut in ${survey.closed}. The last residents left in ${survey.empty}. Start by the open works, turn towards the old tramway and follow the rails past the wagons. The haul road leads down to the pit floor.`)}
    <div class="valley">
      <figure>${photo('guide/tram','The water tower and cottages beyond the tramway, illustrated with game meshes.')}</figure>
      <div>${hint('Clay hopper',sites.loading,'Find the loading point beside the track.')}
      ${hint('Old clay pit',sites.pit,'Follow the ramps down three quarry benches.')}
      ${hint('Company store',sites.store,'Walk back towards the water tower and step inside.')}</div>
    </div>
    </div>
  </section>
  <section aria-labelledby="waterfalls">
    <div class="heading"><h2 id="waterfalls">Six ways down</h2><span>19 — 24</span></div>
    <p>Start on the bank and drag to look around. Press <kbd>L</kbd> to inspect the waterfall. On the map, select the lip or the pool to see the slope in section. Compare the first and fourth falls below. Both drop 12 metres, but the fourth has a long shelf halfway down.</p>
    <div class="pair">${falls}</div>
  </section>
  <section aria-labelledby="canyons">
    <div class="heading"><h2 id="canyons">From rim to river</h2><span>25 — 30</span></div>
    <p>At Niederstadt, a dry wash runs through a slot just ${slot.width.toFixed(1)} m across. Follow the shaded bends, then open the atlas and move the slider across the cut. The height difference from floor to rim is ${slot.depth} m.</p>
    <div class="pair">
      ${canyonStart('bend','25','The seasonal wash')}
      ${canyonStart('narrows','26','Slot floor')}
      ${canyonStart('slotrim','27','Sandstone rim')}
    </div>
    <p>The high rim of Banyu Raya Gorge stands ${gorge.depth} m above the water. Choose a separate start for each level. The terraces run along the valley and there is no marked trail down the cliffs.</p>
    <div class="pair">
      ${canyonStart('gorge','28','High overlook')}
      ${canyonStart('terrace','29','Granite ledge')}
      ${canyonStart('riverbank','30','River bank')}
    </div>
  </section>
  <section aria-labelledby="utilities">
    <div class="heading"><h2 id="utilities">Utilities Way</h2><span>31 — 40</span></div>
    <p>Turn off Wrenington Avenue for a walk through ten yards. Follow the power lines from one end of the road to the other, then cross over at Relay Ridge. On the way back, look for two heating pipes running from Copperline to the glasshouses.</p>
    <div class="pair">${works}</div>
  </section>
  <section aria-labelledby="shores">
    <div class="heading"><h2 id="shores">Rivers &amp; coasts</h2><span>41 — 48</span></div>
    <p>Follow the Marstead around its shingle bars, then cross the Birchway salt marshes at low tide. On the map, move the slider to see where the water will reach. In 3D, press <kbd>L</kbd> to read the local survey.</p>
    <div class="pair">${banks}</div>
  </section>
  <section>
    <div class="heading"><h2 id="outer-isles">Outer Isles</h2><span>49 — 112</span></div>
    <p>Choose an island below. The three-digit number next to its name on each card is the geography feature number. Enter that number in Places → Outer Isles in the atlas to find the same view.</p>
    <nav aria-label="Choose an island">${index}</nav>
  </section>
  ${isles}
  <section><div class="heading"><h2 id="survey">Geomorphology</h2><span>${surveys.length} surveys</span></div>
    <p>The section through each survey centre has its own vertical scale. Open the Postcard to walk or fly. Use Places → Geomorphology in the atlas to compare a second seed.</p>
    ${sections}
  </section>
</main>
<footer><div><b>Using the guide offline</b><p>Keep all three HTML files together in one folder. Open the guide in a desktop browser. The atlas and game open in separate tabs. In the game, press <kbd>N</kbd> for the atlas.</p></div>
 <div class="edition">Elsewhere &nbsp; / &nbsp; ${seed}<br>World &nbsp; ${GENERATOR_ID.slice(0,12)}</div></footer>
<!--
${licences.replaceAll('--','–')}
-->
</body></html>`
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.env.PREVIEW)throw Error('Unset PREVIEW to build both offline applications.')
  await compile()
  const trip=fieldTrip(),html=fieldGuide(trip)
  copyFileSync(resolve(root,'Elsewhere/Elsewhere.html'),resolve(root,'dist/Elsewhere.html'))
  writeFileSync(resolve(root,'dist/Field guide.html'),html)
  console.log('Built dist/Field guide.html and dist/Elsewhere.html with '+Object.keys(trip.cards).length+' playable starts.')
}
