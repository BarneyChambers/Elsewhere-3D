import {button,esc,icon} from './icons.js'

export const collections=['On the road','Local life','City walks','Side streets','High & low','Port & quad','Water & stone','Waterfalls','Canyons','Power & radio','Service yards']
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
    hint:'Use M to explore the lanes around the café.'},
  {id:'wickhaven',shelf:4,title:'The hanging train',
    body:'Take Lift A down to Wickhaven’s tiled arcade or go up to board the suspended train. Clevemere is four stops away.',
    hint:'Press E at the lift. In Exploration, choose Ride S1 upstairs.'},
  {id:'uphill',shelf:4,title:'The garden stair',
    body:'Step inside number 64 on Yorkbridge Road. A flight of stairs cuts through the house and a second climbs to a garden above the street.',
    hint:'Press E at the front door. Head up and out through the back.'},
  {id:'upper',shelf:4,title:'Chapel Way',
    body:'Two streets share the same strip of sky. Follow the ramp above the traffic, then look for the columns beneath the upper lane.',
    hint:'In Exploration, U lets you fly up to the top deck.'},
  {id:'ponor',shelf:4,title:'The lost stream',
    body:'Brookfield Beck flows straight into the foot of a limestone tower. Follow its course to the spring beyond the ridge.',
    hint:'Open N, then Places and Landforms to trace the buried reach.'},
  {id:'flats',shelf:4,title:'Six channels',
    body:'The Brierwood divides as it reaches the sea. Follow the reeds along the edge of the second marsh island, with a channel to either side.',
    hint:'Press M to see the channels and their shares of river flow.'},
  {id:'sands',shelf:4,title:'Beyond the lagoon',
    body:'Walk the spine of a long sand island between the lagoon and open water. Look for driftwood where the grass gives way to beach.',
    hint:'Use K in Exploration to set up a sunset photograph.'},
  {id:'trader',shelf:5,title:'Millham Trader',
    body:'Stand on the edge of berth B1 beside a loaded container ship. Walk towards the bow and look up at the cranes.',
    hint:'Aim at the hull and press L for the ship’s cargo count.'},
  {id:'gantry',shelf:5,title:'Under the cranes',
    body:'Follow the loading lane between the sea and the container stacks. Look for the berth number high on each gantry.',
    hint:'Press M for all six berths. Use U in Exploration to fly over the yard.'},
  {id:'siding',shelf:5,title:'The freight siding',
    body:'The loaded wagons stand beside a second track. Follow the line back to the shed where it disappears beneath the quay.',
    hint:'In N, find the freight link under Places and Infrastructure.'},
  {id:'quad',shelf:5,title:'The Great Quad',
    body:'The clock tower marks Senate House. Cross the lawn to the portico, then look for the tier of windows at the lecture theatre next door.',
    hint:'Open M for building letters. F is the lecture theatre.'},
  {id:'colonnade',shelf:5,title:'Library Arcade',
    body:'Follow the lanterns to the crossing halfway along the covered walk. Turn towards the brick library or cross the quad to Earth Sciences.',
    hint:'Look for B on the library canopy and C across the lawn.'},
  {id:'library',shelf:5,title:'The reading room',
    body:'Four floors of bookcases face the Great Quad. Try a reading chair or take the stairs to the next floor.',
    hint:'E opens the library door. Press L inside to compare four walks.'},
  {id:'crest',shelf:6,title:'Across the dam',
    body:'Cross the crest above three spillways. On the way back, follow the blue pipes down to the turbine hall.',
    hint:'Look upstream for the narrow walkway to the intake.'},
  {id:'mill',shelf:6,title:'The drainage mill',
    body:'The sea is on the other side of the bank. Climb down to the fields and follow the ditches to the pump house.',
    hint:'Press L on the low ground to check your elevation.'},
  {id:'waterbus',shelf:6,title:'Waterbus W1',
    body:'Board at West Gate. Sit up front as the boat slips beneath the bridges and calls at Fish Market and South Basin.',
    hint:'In Exploration, press E and choose Weavers Steps, then Ride W1.'},
  {id:'fish',shelf:6,title:'First catch',
    body:'Step into the market for a look at the fish stalls. The blue canopy across the quay marks the landing for the next boat.',
    hint:'Press E to open the market door.'},
  {id:'abbey',shelf:6,title:'Pilgrim Way',
    body:'Start at the foot of the cliff. Beyond the lodge, turn right for the long climb to the cloister and its two small gardens.',
    hint:'Follow the stone steps all the way to the gate.'},
  {id:'hauty',shelf:6,title:'The last shift',
    body:'The kiln stacks are cold. Walk through the brickworks, then follow the old tram rails past the hopper to the clay pit.',
    hint:'Turn back towards the water tower to find the old company store.'},
  {id:'cascade',shelf:7,title:'Granite staircase',
    body:'Count the short drops as the stream crosses the hillside. It spreads on each ledge, then gathers into a narrow chute again.',
    hint:'Press L by the pool to see how far the water travels.'},
  {id:'plunge',shelf:7,title:'Clear of the cliff',
    body:'A narrow jet arcs out from the rock. Walk round the pool for a side view of the gap behind the falling water.',
    hint:'Look up from the bank to see the lip 23 metres above the pool.'},
  {id:'horsetail',shelf:7,title:'Through the trees',
    body:'The stream starts in a notch in the granite. Follow the white fan down to the shaded pool where it is more than twice as wide.',
    hint:'Try K for a photograph framed by the trees.'},
  {id:'tiered',shelf:7,title:'Two flights',
    body:'The first fall lands on a shelf halfway down the hillside. Cross to the side of the pool to see where the next drop begins.',
    hint:'Open the atlas with N and select the falls to see both ledges.'},
  {id:'curtain',shelf:7,title:'A wall of water',
    body:'A broad lip stretches between two rocky banks. Watch how the water separates into strands before it reaches the pool.',
    hint:'Press L to compare the width of the lip with the diameter of the pool.'},
  {id:'drop',shelf:7,title:'Straight down',
    body:'The stream loses 18 metres in a single drop. From the far bank you can see where the outflow threads between the rocks.',
    hint:'Press M to locate the lip and the channel below it.'},
  {id:'bend',shelf:8,title:'Upper bend',
    body:'Look up at the strip of sky between the walls. The trail follows a dry seasonal stream into the sandstone at Niederstadt.',
    hint:'Follow the sandy path downstream. M shows the bends ahead.'},
  {id:'narrows',shelf:8,title:'Inside the narrows',
    body:'The wash here is less than six metres across. As you round each bend, look for the bands of harder rock that stand out from the wall.',
    hint:'Press L on the floor to measure the depth of the slot.'},
  {id:'slotrim',shelf:8,title:'A cut in the hillside',
    body:'From the high ground, trace the winding crack between the two lips. Look across the gap for the same layers on the opposite wall.',
    hint:'Choose Inside the narrows for a separate start on the floor.'},
  {id:'gorge',shelf:8,title:'Above the Banyu Raya',
    body:'Start on the high rim. Almost 300 metres below, the river winds between cliffs and broad benches of granite.',
    hint:'Press N for the atlas and pick the gorge to measure the section.'},
  {id:'terrace',shelf:8,title:'The middle terrace',
    body:'This shelf runs along the opposite wall. Walk along it and watch the river appear and disappear behind the lower ledges.',
    hint:'Press L to compare your height with the water level.'},
  {id:'riverbank',shelf:8,title:'At the waterline',
    body:'The Banyu Raya is more than fifty metres across here. Stand on the gravel bank and look back up at the high rim, or swim across to the far side.',
    hint:'Choose the river in the atlas to trace its course downstream.'},
  {id:'wind',shelf:9,title:'Into the wind',
    body:'Four turbines stand in staggered pairs. Follow the gravel spur to a tower and look up at the three blades sweeping overhead.',
    hint:'Follow the overhead lines behind the turbines towards the switchyard.'},
  {id:'pylons',shelf:9,title:'Under the wires',
    body:'Two circuits cross the rear of the site on lattice towers. Look for the bend where the lines turn towards the much shorter distribution poles.',
    hint:'Press L beside a pylon to compare the two voltages.'},
  {id:'grid',shelf:9,title:'East Switchyard',
    body:'Trace the incoming wires down to the steel gantries. Walk along the centre lane between the banks of switches and four transformer bays.',
    hint:'Open the atlas to see where the buried cables run.'},
  {id:'solar',shelf:9,title:'Rows of blue',
    body:'Look down the aisles between two banks of tilted panels. Each bank has its own inverter and an underground connection to the transformer.',
    hint:'Press L to check the tilt and output of the array.'},
  {id:'radio',shelf:9,title:'Relay Ridge',
    body:'Three satellite dishes share this site with a cellular mast and a much taller broadcast tower. Walk around a dish to see its curved profile.',
    hint:'Use the local map to find the operations building.'},
  {id:'water',shelf:10,title:'Clear water',
    body:'Follow the water from the pump house to the twin settling tanks. Two covered reservoirs store the filtered supply at the back of the site.',
    hint:'Open the atlas to trace the buried mains.'},
  {id:'sewage',shelf:10,title:'The settling circle',
    body:'Find the six aeration lanes and the pair of circular clarifiers. Follow the access lane between them towards the outlet.',
    hint:'Compare the two process layouts with Northbank Waterworks.'},
  {id:'heat',shelf:10,title:'Twin stacks',
    body:'Walk from the stacks towards the hot water store. A pair of buried mains carries heat next door to Sunfold Glasshouses.',
    hint:'Find the inspection covers and follow the dashed line in the atlas.'},
  {id:'glass',shelf:10,title:'Under glass',
    body:'Step inside the glasshouses and walk between rows of crops. Outside, ten low polytunnels line the service road to the packing hall.',
    hint:'Trace the heating connection back to Copperline in the atlas.'},
  {id:'waste',shelf:10,title:'Sorting day',
    body:'Follow the truck loop past the weighbridge and through the open transfer hall. Four recycling bays sit beside two landfill cells.',
    hint:'Look for the vents on top of the landfill cells.'}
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
    `<button data-do="shelf:${i}" aria-pressed="${main.shelf===i}">${esc(name)}</button>`).join('')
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

