// The same seed, map features, pictures and starting saves as the two apps.
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {postcards} from '../src/postcards.js'
import {esc} from '../src/icons.js'
import {compile} from './build.mjs'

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
  const stops=sites.station.feature.transit.stops.map(s=>({
    tour:'levels',name:s.name,p:s.entry,z:18.8,feature:{id:s.id},at:s.at
  }))
  return {cards,sites,stops}
}

export function mapLink({tour,p,z,feature}){
  return map+'#'+new URLSearchParams({seed,x:p[0].toFixed(2),y:p[1].toFixed(2),z,tour,feature:feature.id})
}
const photo=(name,alt)=>`<img src="data:image/webp;base64,${data('assets/'+name+'.webp')}" alt="${esc(alt)}">`
const play=(id,label='Open in 3D')=>`<a class="play" href="${game}?postcard=${id}"><svg aria-hidden="true" width="12" height="14" viewBox="0 0 12 14"><path d="M1 1L11 7 1 13Z" fill="currentColor"/></svg>${esc(label)}</a>`
const locate=(site,label='See on map')=>`<a class="find" href="${esc(mapLink(site))}">${esc(label)} <span aria-hidden="true">↗</span></a>`
const hint=(label,site,content)=>`<a class="inset" href="${esc(mapLink(site))}"><strong>${esc(label)} ↗</strong><span>${content}</span></a>`

export function fieldGuide(trip=fieldTrip()){
  const {cards,sites,stops}=trip
  const fontCSS=fonts.map(([name,font,weight])=>`@font-face{font-family:${name};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${data('node_modules/@fontsource/'+font+'/files/'+font+'-latin-'+weight+'-normal.woff2')}) format('woff2')}`).join('\n')
  const licences=fonts.map(([,font])=>font+'\n'+read('node_modules/@fontsource/'+font+'/LICENSE')).join('\n\n')
  const station=cards.wickhaven.site.feature.transit
  const stopList=stops.map((s,i)=>`<li><a href="${esc(mapLink(s))}"><b>${esc(s.name)}</b><span>${i?((s.at-stops[0].at)/1000).toFixed(2)+' km':'Board here'}</span></a></li>`).join('')
  function chapter(id,no,label,alt,body,extra=''){
    const card=cards[id]
    return `<article id="${id}" aria-labelledby="title-${id}"><figure>${photo('postcards/'+id,alt)}<figcaption>${no}</figcaption></figure>
    <div class="notes"><p class="eyebrow">${esc(label)}</p><h3 id="title-${id}">${esc(card.title)}</h3><p>${body}</p>
    <div class="actions">${play(id)}${locate(card.site)}</div>${extra}</div></article>`
  }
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
  <nav aria-label="Applications"><a href="${map}">Atlas ↗</a><a href="${game}">Elsewhere 3D ↗</a></nav>
</header>
<main>
  <section class="mast" aria-labelledby="title">
    <div class="intro">
      <p class="eyebrow">Field guide &nbsp; / &nbsp; ${seed}</p>
      <h1 id="title">High <em>&amp;</em> low</h1>
      <p>Ride above the streets of Northwick, follow a stream under a mountain and cross the lagoon to the open sea.</p>
      <div class="actions">${play('wickhaven','Start at '+station.name)}${locate(sites.station,'Station map')}</div>
    </div>
    <figure>${photo('postcards/wickhaven','A suspended train passes the platform at Wickhaven.')}<figcaption>01 &nbsp; / &nbsp; The hanging train</figcaption></figure>
  </section>
  <section class="line" aria-label="S1 station maps">
    <div class="roundel">S1</div><ol>${stopList}</ol>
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
  const html=fieldGuide()
  copyFileSync(resolve(root,'Elsewhere/Elsewhere.html'),resolve(root,'dist/Elsewhere.html'))
  writeFileSync(resolve(root,'dist/Field guide.html'),html)
  console.log('Built dist/Field guide.html and dist/Elsewhere.html with six playable starts.')
}
