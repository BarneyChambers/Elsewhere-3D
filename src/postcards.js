import {button,esc,icon} from './icons.js'

export const collections=['On the road','Local life','City walks','Side streets']
export const postcards=[
  {id:'club',shelf:0,title:'Motor Club',
    body:'Six classics at the pub. The keys are still in them. Try the pink Finch or the Wildland 4×4.',
    hint:'Look at a car up close. Press E to get in.'},
  {id:'vesper',shelf:0,title:'Green Road',
    body:'An open stretch of tarmac and a full tank in the quickest car here. There’s a long bend at the far end.',
    hint:'Hold W to accelerate. V switches the camera.'},
  {id:'gt',shelf:0,title:'Tuning day',
    body:'A Mistral GT is waiting at the pumps. Try softer springs or a shorter final drive, then take it round the block.',
    hint:'Press T for Handling. Shift P shows wheel loads.'},
  {id:'picket',shelf:0,title:'Meadow Way',
    body:'One pink Finch Rally, a picket fence and a neighbour who’s long gone. The gap you leave behind stays open.',
    hint:'Drive straight ahead. Space pulls the handbrake.'},
  {id:'scout',shelf:0,title:'The spare',
    body:'The Scout’s front left tyre is losing air. There’s a spare in the boot and a service stop across the forecourt.',
    hint:'Open the boot with O. Check the front left with Shift P.'},
  {id:'pass',shelf:0,title:'Briar Pass',
    body:'The van is already sliding towards the rail. Watch the landing, then see what survived in the back.',
    hint:'When the van settles, press R to right it or E to get out.'},
  {id:'forest',shelf:1,title:'Forest watch',
    body:'Two roe deer have come out of the trees. Stay low and watch them before they hear you.',
    hint:'Shift B raises your binoculars. Press E to log a sighting.'},
  {id:'dairy',shelf:1,title:'The dairy',
    body:'A few cattle are grazing beyond the road. Bring greens and an empty bottle. Save some feed for the sheep.',
    hint:'Get close to a cow, stop and press E to feed it.'},
  {id:'camp',shelf:1,title:'The Puffin',
    body:'The Puffin is packed for a slow trip out of Monkhaven. Stop at the kitchen hatch to make something to eat before you leave.',
    hint:'Press E by the caravan for the camp menu.'},
  {id:'orders',shelf:1,title:'Special orders',
    body:'There’s an exchange inside Sunray Motors. Check the local prices, then find the next business in your road book.',
    hint:'Open J and choose Shops to find other counters.'},
  {id:'market',shelf:1,title:'Prince Road',
    body:'The scales are out at number 566. Check what the shopkeeper wants today and see how far one good trade will take you.',
    hint:'Press E to search the shelf and trade.'},
  {id:'canteen',shelf:1,title:'Lunch break',
    body:'A steam hob is still warm outside the works. You have rice, beans and fresh herbs in your pack.',
    hint:'Press E at the hob to see what you can cook.'},
  {id:'lanterns',shelf:2,title:'Neon rain',
    body:'Follow the lights along Xinggang Road. The blue signs lead past the bank and the photo shop at number 10.',
    hint:'K opens Photo mode. H hides the controls.'},
  {id:'bluehour',shelf:2,title:'Blue hour',
    body:'Fresh snow has covered the road in Malinka. Look for the bakery under the warm windows of the apartment blocks.',
    hint:'Press Tab near a shelf to see what’s within reach.'},
  {id:'highline',shelf:2,title:'Glass towers',
    body:'Start on the street below the gold towers of Muruj al-Raml. Head up for a view of the stepped roofs and spires.',
    hint:'In Exploration, U starts a free flight and Space climbs.'},
  {id:'arcades',shelf:2,title:'Cut stone',
    body:'Louvault’s lamps are coming on. Start by the restaurant and follow the iron balconies down to the next corner.',
    hint:'Press M to choose a street and plan your walk.'},
  {id:'centre',shelf:2,title:'Market square',
    body:'Start under the striped awnings of Govind Vihar with an empty bottle and sixteen coins. The clock keeps market time.',
    hint:'Trade at Sun Orchard or fill your bottle at the fountain.'},
  {id:'porcelain',shelf:2,title:'Blue tiles',
    body:'The pavement ripples past the bar in Canto do Campo. Follow the tile friezes above the shops and look for an open door.',
    hint:'Aim at a door and press E to enter.'},
  {id:'gables',shelf:3,title:'Timber row',
    body:'An afternoon walk through Säveköping. Look for the electronics shop behind the painted boards and steep gables.',
    hint:'Press Tab beside a display to check for parts.'},
  {id:'bricklane',shelf:3,title:'Copper Kettle',
    body:'On Grove Road, the red awning marks a café at number 1226. Step inside and look for supplies before setting out.',
    hint:'Aim at the door and press E, then Tab near the counter.'},
  {id:'dial',shelf:3,title:'The red tower',
    body:'Find the school clock above the tiled roofs of Canto do Campo. Watch the hands from the street or circle the four turrets.',
    hint:'In Exploration, K opens the time and weather controls.'},
  {id:'greenway',shelf:3,title:'Morning bread',
    body:'The first light is catching the wooden verandas in Banyu Tinggi. The lettering on the bakery reads Toko Roti.',
    hint:'Look for supplies inside the bakery with Tab.'},
  {id:'winds',shelf:3,title:'Winter sun',
    body:'Sunlight cuts through the screens above the shops in Burj al-Raml. Start outside the clothes shop on a cold morning.',
    hint:'Open Tab near clothing and check its storage space.'},
  {id:'spice',shelf:3,title:'Tea lane',
    body:'Find the kettle sign at number 23 under Govind Vihar’s painted balconies. The market is a few blocks away.',
    hint:'Use M to explore the lanes around the café.'}
]

export function tripState(files,id,survival,nonce){
  const item=postcards.find(c=>c.id===id)
  if(!item||!files[id])return null
  const saved=structuredClone(files[id].start)
  saved.nonce=nonce
  saved.mode=survival?'survival':'explore'
  saved.postcard=id
  const stamp=n=>String(n).padStart(2,'0')
  saved.records=[{time:stamp(Math.floor(saved.clock/60)%24)+':'+stamp(Math.floor(saved.clock)%60),day:1,
    text:'Arrived in '+saved.town+' · '+item.title+'. '+item.hint}]
  if(survival)delete saved.climateControl
  return saved
}

export function galleryHTML({card,survival},files){
  const main=postcards.find(t=>t.id===card)||postcards[0]
  const {start,picture}=files[main.id]
  const index=postcards.indexOf(main)+1
  const tabs=collections.map((name,i)=>
    `<button data-do="shelf:${i}" aria-pressed="${main.shelf===i}">${name}</button>`).join('')
  const strip=postcards.filter(t=>t.shelf===main.shelf).map(t=>
    `<button class="tripThumb" data-do="pickCard:${t.id}" aria-pressed="${main===t}"><img alt="" src="${files[t.id].picture}"><span>${esc(t.title)}</span></button>`).join('')
  const mode=(active,id,name)=>`<button data-do="tripMode:${id}" aria-pressed="${active}">${icon(id==='survival'?'camp':'compass')} ${name}</button>`
  return `<div class="tripSpread">
    <div class="tripPage" aria-live="polite">
      <div class="tripPrint">
        <img alt="${esc(main.title)} in ${esc(start.town)}" src="${picture}">
        <div class="tripPlace">${esc(start.town)}<span>№ ${String(index).padStart(2,'0')}</span></div>
      </div>
      <div class="tripCopy"><h3>${esc(main.title)}</h3><p>${esc(main.body)}</p><small>${icon('star',16)} ${esc(main.hint)}</small></div>
    </div>
    <div class="tripAlbum">
      <div class="tripSwitch">${tabs}</div>
      <div class="tripThumbnails">${strip}</div>
    </div>
  </div>
  <div class="tripFooter">
    <div class="tripSwitch">${mode(!survival,'explore','Exploration')}${mode(survival,'survival','Survival')}</div>
    <p aria-live="polite">${survival?'Infected and survival needs are active.':'No infected or lethal needs.'}<br>Starts a separate save.</p>
    ${button('visit:'+main.id,'Start here','play','primary')}
  </div>`
}

