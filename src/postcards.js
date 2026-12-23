import {keyName} from './key-bindings.js'
import {standardRules} from './world-rules.js'
import {button,esc,icon} from './icons.js'
import {albumTabs} from './album-tabs.js'
import {districtAlbum,districtKey} from './district-cards.js'
import {buildingAlbum} from './building-cards.js'
import {landformAlbum} from './formation-cards.js'

export const collections=['On the road','Local life','City walks','Side streets','High & low','Port & quad','Water & stone','Waterfalls','Canyons','Power & radio','Service yards','River bends','Sea inlets',
  'Windward','High tide','Cinder','Rime ice','Rime pass','Ochre','Vine steps','Vine roads','City lines','Old town','Upstairs','Foundry','Reed Vale']
export const postcards=[
  {id:'club',shelf:0,title:'Motor Club',
    body:'Six classics at the pub. The keys are still in them. Try the pink Finch or the Wildland 4×4.',
    get hint(){return `Look at a car up close. Press ${keyName('use')} to get in.`}},
  {id:'vesper',shelf:0,title:'Green Road',
    body:'An open stretch of tarmac and a full tank in the quickest car here. There’s a long bend at the far end.',
    get hint(){return `Use ${keyName('gas')} to accelerate. ${keyName('cockpit')} switches the camera.`}},
  {id:'gt',shelf:0,title:'Tuning day',
    body:'A Mistral GT is waiting at the pumps. Try softer springs or a shorter final drive, then take it round the block.',
    get hint(){return `Press ${keyName('workshop')} for Handling. ${keyName('loads')} shows wheel loads.`}},
  {id:'picket',shelf:0,title:'Meadow Way',
    body:'One pink Finch Rally, a garden fence and a neighbour who’s long gone. The gap you leave behind stays open.',
    get hint(){return `Drive straight ahead. ${keyName('handbrake')} pulls the handbrake.`}},
  {id:'scout',shelf:0,title:'The spare',
    body:'The Scout’s front left tyre is losing air. There’s a spare in the boot and a service stop across the forecourt.',
    get hint(){return `Open the boot with ${keyName('boot')}. Check the front left with ${keyName('loads')}.`}},
  {id:'pass',shelf:0,title:'Briar Pass',
    body:'The van is already sliding towards the rail. Watch the landing, then see what survived in the back.',
    get hint(){return `When the van settles, press ${keyName('recover')} to right it or ${keyName('exit')} to get out.`}},
  {id:'forest',shelf:1,title:'Forest watch',
    body:'Two roe deer have come out of the trees. Stay low and watch them before they hear you.',
    get hint(){return `${keyName('glasses')} raises your binoculars. Press ${keyName('mark')} to log a sighting.`}},
  {id:'dairy',shelf:1,title:'The dairy',
    body:'A few cattle are grazing beyond the road. Bring greens and an empty bottle. Save some feed for the sheep.',
    get hint(){return `Get close to a cow, stop and press ${keyName('use')} to feed it.`}},
  {id:'camp',shelf:1,title:'The Puffin',
    body:'The Puffin is packed for a slow trip out of Monkhaven. Stop at the kitchen hatch to make something to eat before you leave.',
    get hint(){return `Press ${keyName('use')} by the caravan for the camp menu.`}},
  {id:'orders',shelf:1,title:'Special orders',
    body:'There’s an exchange inside Sunray Motors. Check the local prices, then find the next business in your road book.',
    get hint(){return `Open ${keyName('journal')} and choose Shops to find other counters.`}},
  {id:'market',shelf:1,title:'Prince Road',
    body:'The scales are out at number 566. Check what the shopkeeper wants today and see how far one good trade will take you.',
    get hint(){return `Press ${keyName('use')} to search the shelf and trade.`}},
  {id:'canteen',shelf:1,title:'Lunch break',
    body:'A steam hob is still warm outside the works. You have rice, beans and fresh herbs in your pack.',
    get hint(){return `Press ${keyName('use')} at the hob to see what you can cook.`}},
  {id:'lanterns',shelf:2,title:'Neon rain',
    body:'Follow the lights along Xinggang Road. The blue signs lead past the bank and the photo shop at number 10.',
    get hint(){return `${keyName('photo')} opens Photo mode. ${keyName('hud')} hides the controls.`}},
  {id:'bluehour',shelf:2,title:'Blue hour',
    body:'Fresh snow has covered the road in Malinka. Look for the bakery under the warm windows of the apartment blocks.',
    get hint(){return `Press ${keyName('quickPack')} near a shelf to see what’s within reach.`}},
  {id:'highline',shelf:2,title:'Glass towers',
    body:'Start on the street below the gold towers of Muruj al-Raml. Head up for a view of the stepped roofs and spires.',
    get hint(){return `In Exploration, ${keyName('flight')} starts a free flight and ${keyName('rise')} climbs.`}},
  {id:'arcades',shelf:2,title:'Cut stone',
    body:'Louvault’s lamps are coming on. Start by the restaurant and follow the iron balconies down to the next corner.',
    get hint(){return `Press ${keyName('map')} to choose a street and plan your walk.`}},
  {id:'centre',shelf:2,title:'Market square',
    body:'Start under the striped awnings of Govind Vihar with an empty bottle and sixteen coins. The clock keeps market time.',
    hint:'Trade at Sun Orchard or fill your bottle at the fountain.'},
  {id:'porcelain',shelf:2,title:'Blue tiles',
    body:'The pavement ripples past the bar in Canto do Campo. Follow the tile friezes above the shops and look for an open door.',
    get hint(){return `Aim at a door and press ${keyName('use')} to enter.`}},
  {id:'gables',shelf:3,title:'Timber row',
    body:'An afternoon walk through Säveköping. Look for the electronics shop behind the painted boards and steep gables.',
    get hint(){return `Press ${keyName('quickPack')} beside a display to check for parts.`}},
  {id:'bricklane',shelf:3,title:'Copper Kettle',
    body:'On Grove Road, the red awning marks a café at number 1226. Step inside and look for supplies before setting out.',
    get hint(){return `Aim at the door and press ${keyName('use')}, then ${keyName('quickPack')} near the counter.`}},
  {id:'dial',shelf:3,title:'The red tower',
    body:'Find the school clock above the tiled roofs of Canto do Campo. Watch the hands from the street or circle the four turrets.',
    get hint(){return `In Exploration, ${keyName('photo')} opens the time and weather controls.`}},
  {id:'greenway',shelf:3,title:'Morning bread',
    body:'The first light is catching the wooden verandas in Banyu Tinggi. The lettering on the bakery reads Toko Roti.',
    get hint(){return `Look for supplies inside the bakery with ${keyName('quickPack')}.`}},
  {id:'winds',shelf:3,title:'Winter sun',
    body:'Sunlight cuts through the screens above the shops in Burj al-Raml. Start outside the clothes shop on a cold morning.',
    get hint(){return `Open ${keyName('quickPack')} near clothing and check its storage space.`}},
  {id:'spice',shelf:3,title:'Tea lane',
    body:'Find the kettle sign at number 23 under Govind Vihar’s painted balconies. The market is a few blocks away.',
    get hint(){return `Use ${keyName('map')} to explore the lanes around the café.`}},
  {id:'wickhaven',shelf:4,title:'The hanging train',
    body:'Take Lift A down to Wickhaven’s tiled arcade or go up to board the suspended train. Clevemere is four stops away.',
    get hint(){return `Press ${keyName('use')} at the lift. In Exploration, choose Ride S1 upstairs.`}},
  {id:'uphill',shelf:4,title:'The garden stair',
    body:'Step inside number 138 on Kirkden Street. A flight of stairs cuts through the house and a second climbs to a garden above the street.',
    get hint(){return `Press ${keyName('use')} at the front door. Head up and out through the back.`}},
  {id:'upper',shelf:4,title:'Chapel Way',
    body:'Two streets share the same strip of sky. Follow the ramp above the traffic, then look for the columns beneath the upper lane.',
    get hint(){return `In Exploration, ${keyName('flight')} lets you fly up to the top deck.`}},
  {id:'ponor',shelf:4,title:'The lost stream',
    body:'Brookfield Beck flows straight into the foot of a limestone tower. Follow its course to the spring beyond the ridge.',
    get hint(){return `Open ${keyName('atlas')}, then Places and Landforms to trace the buried reach.`}},
  {id:'flats',shelf:4,title:'Six channels',
    body:'The Brierwood divides as it reaches the sea. Follow the reeds along the edge of the second marsh island, with a channel to either side.',
    get hint(){return `Press ${keyName('map')} to see the channels and their shares of river flow.`}},
  {id:'sands',shelf:4,title:'Beyond the lagoon',
    body:'Walk the spine of a long sand island between the lagoon and open water. Look for driftwood where the grass gives way to beach.',
    get hint(){return `Use ${keyName('photo')} in Exploration to set up a sunset photograph.`}},
  {id:'trader',shelf:5,title:'Millham Trader',
    body:'Stand on the edge of berth B1 beside a loaded container ship. Walk towards the bow and look up at the cranes.',
    get hint(){return `Aim at the hull and press ${keyName('inspect')} for the ship’s cargo count.`}},
  {id:'gantry',shelf:5,title:'Under the cranes',
    body:'Follow the loading lane between the sea and the container stacks. Look for the berth number high on each gantry.',
    get hint(){return `Press ${keyName('map')} for all six berths. Use ${keyName('flight')} in Exploration to fly over the yard.`}},
  {id:'siding',shelf:5,title:'The freight siding',
    body:'The loaded wagons stand beside a second track. Follow the line back to the shed where it disappears beneath the quay.',
    get hint(){return `In ${keyName('atlas')}, find the freight link under Places and Infrastructure.`}},
  {id:'quad',shelf:5,title:'The Great Quad',
    body:'The clock tower marks Senate House. Cross the lawn to the portico, then look for the tier of windows at the lecture theatre next door.',
    get hint(){return `Open ${keyName('map')} for building letters. F is the lecture theatre.`}},
  {id:'colonnade',shelf:5,title:'Library Arcade',
    body:'Follow the lanterns to the crossing halfway along the covered walk. Turn towards the brick library or cross the quad to Earth Sciences.',
    hint:'Look for B on the library canopy and C across the lawn.'},
  {id:'library',shelf:5,title:'The reading room',
    body:'Four floors of bookcases face the Great Quad. Try a reading chair or take the stairs to the next floor.',
    get hint(){return `${keyName('use')} opens the library door. Press ${keyName('inspect')} inside to compare four walks.`}},
  {id:'crest',shelf:6,title:'Across the dam',
    body:'Cross the crest above three spillways. On the way back, follow the blue pipes down to the turbine hall.',
    hint:'Look upstream for the narrow walkway to the intake.'},
  {id:'mill',shelf:6,title:'The drainage mill',
    body:'The sea is on the other side of the bank. Climb down to the fields and follow the ditches to the pump house.',
    get hint(){return `Press ${keyName('inspect')} on the low ground to check your elevation.`}},
  {id:'waterbus',shelf:6,title:'Waterbus W1',
    body:'Board at West Gate. Sit up front as the boat slips beneath the bridges and calls at Fish Market and South Basin.',
    get hint(){return `In Exploration, press ${keyName('use')} and choose Weavers Steps, then Ride W1.`}},
  {id:'fish',shelf:6,title:'First catch',
    body:'Step into the market for a look at the fish stalls. The blue canopy across the quay marks the landing for the next boat.',
    get hint(){return `Press ${keyName('use')} to open the market door.`}},
  {id:'abbey',shelf:6,title:'Pilgrim Way',
    body:'Start at the foot of the cliff. Beyond the lodge, turn right for the long climb to the cloister and its two small gardens.',
    hint:'Follow the stone steps all the way to the gate.'},
  {id:'hauty',shelf:6,title:'The last shift',
    body:'The kiln stacks are cold. Walk through the brickworks, then follow the old tram rails past the hopper to the clay pit.',
    hint:'Turn back towards the water tower to find the old company store.'},
  {id:'cascade',shelf:7,title:'Granite staircase',
    body:'Count the short drops as the stream crosses the hillside. It spreads on each ledge, then gathers into a narrow chute again.',
    get hint(){return `Press ${keyName('inspect')} by the pool to see how far the water travels.`}},
  {id:'plunge',shelf:7,title:'Clear of the cliff',
    body:'A narrow jet arcs out from the rock. Walk round the pool for a side view of the gap behind the falling water.',
    hint:'Look up from the bank to see the lip 23 metres above the pool.'},
  {id:'horsetail',shelf:7,title:'Through the trees',
    body:'The stream starts in a notch in the granite. Follow the white fan down to the shaded pool where it is more than twice as wide.',
    get hint(){return `Try ${keyName('photo')} for a photograph framed by the trees.`}},
  {id:'tiered',shelf:7,title:'Two flights',
    body:'The first fall lands on a shelf halfway down the hillside. Cross to the side of the pool to see where the next drop begins.',
    get hint(){return `Open the atlas with ${keyName('atlas')} and select the falls to see both ledges.`}},
  {id:'curtain',shelf:7,title:'A wall of water',
    body:'A broad lip stretches between two rocky banks. Watch how the water separates into strands before it reaches the pool.',
    get hint(){return `Press ${keyName('inspect')} to compare the width of the lip with the diameter of the pool.`}},
  {id:'drop',shelf:7,title:'Straight down',
    body:'The stream loses 18 metres in a single drop. From the far bank you can see where the outflow threads between the rocks.',
    get hint(){return `Press ${keyName('map')} to locate the lip and the channel below it.`}},
  {id:'bend',shelf:8,title:'Upper bend',
    body:'Look up at the strip of sky between the walls. The trail follows a dry seasonal stream into the sandstone at Niederstadt.',
    get hint(){return `Follow the sandy path downstream. ${keyName('map')} shows the bends ahead.`}},
  {id:'narrows',shelf:8,title:'Inside the narrows',
    body:'The wash here is less than six metres across. As you round each bend, look for the bands of harder rock that stand out from the wall.',
    get hint(){return `Press ${keyName('inspect')} on the floor to measure the depth of the slot.`}},
  {id:'slotrim',shelf:8,title:'A cut in the hillside',
    body:'From the high ground, trace the winding crack between the two lips. Look across the gap for the same layers on the opposite wall.',
    hint:'Choose Inside the narrows for a separate start on the floor.'},
  {id:'gorge',shelf:8,title:'Above the Banyu Raya',
    body:'Start on the high rim. Almost 300 metres below, the river winds between cliffs and broad benches of granite.',
    get hint(){return `Press ${keyName('atlas')} for the atlas and pick the gorge to measure the section.`}},
  {id:'terrace',shelf:8,title:'The middle terrace',
    body:'This shelf runs along the opposite wall. Walk along it and watch the river appear and disappear behind the lower ledges.',
    get hint(){return `Press ${keyName('inspect')} to compare your height with the water level.`}},
  {id:'riverbank',shelf:8,title:'At the waterline',
    body:'The Banyu Raya is more than fifty metres across here. Stand on the gravel bank and look back up at the high rim, or swim across to the far side.',
    hint:'Choose the river in the atlas to trace its course downstream.'},
  {id:'wind',shelf:9,title:'Into the wind',
    body:'Four turbines stand in staggered pairs. Follow the gravel spur to a tower and look up at the three blades sweeping overhead.',
    hint:'Follow the overhead lines behind the turbines towards the switchyard.'},
  {id:'pylons',shelf:9,title:'Under the wires',
    body:'Two circuits cross the rear of the site on lattice towers. Look for the bend where the lines turn towards the much shorter distribution poles.',
    get hint(){return `Press ${keyName('inspect')} beside a pylon to compare the two voltages.`}},
  {id:'grid',shelf:9,title:'East Switchyard',
    body:'Trace the incoming wires down to the steel gantries. Walk along the centre lane between the banks of switches and four transformer bays.',
    hint:'Open the atlas to see where the buried cables run.'},
  {id:'solar',shelf:9,title:'Rows of blue',
    body:'Look down the aisles between two banks of tilted panels. Each bank has its own inverter and an underground connection to the transformer.',
    get hint(){return `Press ${keyName('inspect')} to check the tilt and output of the array.`}},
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
    hint:'Look for the vents on top of the landfill cells.'},
  {id:'braids',shelf:11,title:'Among the gravel bars',
    body:'Stand on a shingle bar in the Marstead. Four side channels peel away from the main flow and rejoin it downstream.',
    hint:'Use the atlas to follow one thread from its split to its join.'},
  {id:'oxbow',shelf:11,title:'The lost bend',
    body:'Follow the crescent of reeds around a former bend of the Marstead. A dry neck of land separates the lake from the river.',
    hint:'Look for the two ends of the lake nearest the river.'},
  {id:'plain',shelf:11,title:'When the river rises',
    body:'Cross the flood meadow towards the natural levee. The backswamp fills first and the higher meadow floods last.',
    hint:'Move the river slider in the atlas to compare the flood limits.'},
  {id:'estuary',shelf:11,title:'Where the waters meet',
    body:'Look upstream from the salt marsh at the mouth of the Birchway. Follow the tidal channel out to brackish water.',
    hint:'Find the two tidal creeks beside the main channel.'},
  {id:'fjord',shelf:12,title:'Over Kaldvik',
    body:'Look down the narrow arm of the sea between two granite walls. The basin deepens beyond a shallow sill at its mouth.',
    hint:'Compare the height of the two summits in the atlas.'},
  {id:'lagoon',shelf:12,title:'The sheltered shore',
    body:'Stand on the outer dune and look back across Birchway Lagoon. A long sand spit shelters the shallows from the open sea.',
    hint:'Trace the gap that lets sea water into the lagoon.'},
  {id:'spit',shelf:12,title:'The sand bridge',
    body:'Start on Birchway Crag. Find the narrow tombolo that ties the island to the shore, then trace the hook of the spit.',
    hint:'Walk down from the rock to the sand neck.'},
  {id:'creeks',shelf:12,title:'Between tides',
    body:'Watch the tide cover the mudflats below the salt marsh. The tidal creeks carry water even at low tide.',
    hint:'Move the tide slider in the atlas to see which banks flood first.'},
  {id:'needleeye',shelf:13,feature:5,title:'The eye of the cape',
    body:'A basalt arch carries a footpath to the outer rock. Swimmers can pass between its two feet.',
    hint:'Climb north to the cap, then look through the vault from the water.'},
  {id:'sentinels',shelf:13,feature:6,title:'The sentinels',
    body:'Detached pillars mark the old line of the cape. Each column has its own wave-cut foot and sloping crown.',
    hint:'Cross the arch and look east along the line of sea stacks.'},
  {id:'netlane',shelf:13,feature:91,title:'Net lane',
    body:'Two lanes on piles run out from the strand. They meet over a passage wide enough for a fishing boat.',
    hint:'Follow the raised walk to the far junction and return past the boat shed.'},
  {id:'pilehouse',shelf:13,feature:34,title:'Above the tide',
    body:'Colour-washed homes stand on separate timber piles. The space beneath the plank floors floods with the sea.',
    hint:'Use the short side bridges to walk through the front doors.'},
  {id:'smokehouse',shelf:13,feature:38,title:'At the smokehouse',
    body:'A long shed spans the end of the pier. Its working platform rests on a second set of piles.',
    hint:'Go east to the double doors. The far door opens on the drying deck.'},
  {id:'drift',shelf:14,feature:93,title:'The mooring ropes',
    body:'Houseboats share a floating timber quay. Steel guide piles steady the hulls and a sloping gangway joins the strand.',
    hint:'Descend the gangway and take the pontoon past all three cabins.'},
  {id:'tideway',shelf:14,feature:58,title:'The low crossing',
    body:'High water cuts Netmakers Strand. A signed dry road bends inland around the flooded section.',
    hint:'Compare low and high tide in the atlas. At high water take the west turn.'},
  {id:'sound',shelf:14,feature:96,title:'Road across the sound',
    body:'An embankment runs out into the shallows. A high central span keeps the tidal race open under the road.',
    hint:'Follow the dashed centre line to the island and look back along the southern seawall.'},
  {id:'reclaim',shelf:14,feature:97,title:'The straight shore',
    body:'A squared island of engineered fill stands between two natural shores. The original tidal channel still runs west of the revetment.',
    hint:'Walk the straight seawall, then cross to the curving beach beyond it.'},
  {id:'ember',shelf:15,feature:7,title:'The notched rim',
    body:'A ring of volcanic rock encloses a lake at 143 metres. The eastern notch feeds a single outlet to the sea.',
    hint:'Trace the blue spillway through the lowest break in the rim.'},
  {id:'aa',shelf:15,feature:8,title:'Black glass',
    body:'Parallel wrinkles in the old lava stream end in a broken toe. Only pioneer vegetation takes root on the basalt.',
    hint:'Follow the flow downhill to the first plants beyond its edge.'},
  {id:'fumarole',shelf:15,feature:9,title:'The turquoise fault',
    body:'Hot springs follow a single fracture below the rim. Each steam plume rises inside its own mineral rim.',
    hint:'Look across the white sinter terraces to see the vents line up.'},
  {id:'haven',shelf:15,feature:100,title:'The blue escape route',
    body:'The village bends around a debris fan below the crater. A blue-marked evacuation stair leads to a high assembly terrace.',
    hint:'Stay outside the red stones and follow the blue arrows uphill.'},
  {id:'cirque',shelf:16,feature:10,title:'The ice bowl',
    body:'Two hanging valleys meet a U-shaped trough. Beyond them the headwall curves around a pocket of permanent ice.',
    hint:'Look back south to see both feeders above the broad valley floor.'},
  {id:'tabletop',shelf:16,feature:21,title:'The high table',
    body:'A shallow tilt runs across the high plateau. Walk to its edge to see the abrupt break in slope.',
    hint:'Watch for reindeer in the snow. A red pickup is parked on your left.'},
  {id:'scarp',shelf:16,feature:22,title:'The two benches',
    body:'Two tracks follow the same escarpment at different heights. The upper track stays on the lip above the lower bench.',
    hint:'Compare the paths on either side of the cliff symbol.'},
  {id:'hogback',shelf:16,feature:23,title:'The tilted beds',
    body:'A long dip slope climbs to the crest from the west. The eastern face is four times steeper.',
    hint:'Fly across the crest to compare the two profiles.'},
  {id:'rockfall',shelf:16,feature:25,title:'The missing slope',
    body:'A pale scar leads downhill to a tongue of fallen rock. Fresh debris has buried the older ground cover.',
    hint:'Follow the boulder sizes from the crown to the toe.'},
  {id:'saddle',shelf:16,feature:27,title:'At the saddle',
    body:'The pass road climbs from both sides towards the low point between two summits. Its crest is 235 metres up.',
    hint:'Turn north and follow the road towards the ledge houses.'},
  {id:'frostheath',shelf:17,feature:29,title:'Beyond the thaw',
    body:'Exposed peat hummocks and frost polygons persist through the summer thaw. Seasonal snow lies above the frozen ground.',
    hint:'Change the snowfall in Photo mode and look for the polygon edges.'},
  {id:'shelfroad',shelf:17,feature:51,title:'On the shelf',
    body:'The west verge rests on a retaining wall while the uphill side cuts into the face. The edge follows every bend.',
    hint:'Follow the barrier towards the covered gallery.'},
  {id:'snowshed',shelf:17,feature:59,title:'Under the snow shed',
    body:'A row of piers holds up an avalanche gallery. The open side gives way to a tunnel through the next spur.',
    hint:'Walk the covered road to the northern portal.'},
  {id:'ledge',shelf:17,feature:35,title:'The ledge doors',
    body:'Three houses face a single narrow ledge cut into the mountainside. Short paths meet each doorway at the same altitude.',
    hint:'Head east from the portal and follow the doors north.'},
  {id:'bothy',shelf:17,feature:89,title:'Last light at the refuge',
    body:'A marked mountain path ends at a red-roofed refuge above the snow line. Stone steps cover the final rise.',
    hint:'Climb the last flight and walk inside the shelter.'},
  {id:'flutes',shelf:18,feature:24,title:'Seven fluted spurs',
    body:'Seven branching gullies feed a single wash between steep sandstone ribs. The ridgelines survive between the channels.',
    hint:'Follow any side gully to the fan below the valley.'},
  {id:'outwash',shelf:18,feature:26,title:'The gravel apron',
    body:'The wash spreads out as the slope slackens. Five shallow feeder channels diverge across the cone of gravel.',
    hint:'Look for the sharp change in grade at the northern apex.'},
  {id:'slipface',shelf:18,feature:30,title:'Across the slip faces',
    body:'Wind has piled the sand into long parallel ridges. The short lee face drops into a sheltered trough.',
    hint:'Walk east across three crests, then follow a trough north.'},
  {id:'datewell',shelf:18,feature:90,title:'The date well',
    body:'A spring supplies orchard channels and a small ring of adobe houses. A fixed water budget limits the number of households.',
    hint:'Trace the green band from the well to the last irrigated trees.'},
  {id:'benches',shelf:18,feature:64,title:'The ochre pit',
    body:'Four working benches descend into the quarry. A continuous haul road winds to the loading floor.',
    hint:'Follow the marked outer edge downhill. Each bench is eight metres below the last.'},
  {id:'rice',shelf:19,feature:28,title:'Steps of green',
    body:'Seven cultivation strips run east to west. Stone risers hold the soil while a stair connects the narrow ends.',
    hint:'Climb beside the walls to see each strip meet the stair.'},
  {id:'thousand',shelf:19,feature:55,title:'The long stair',
    body:'A stair street climbs 80 metres through the village. Broad landings line up with the front paths of houses on either side.',
    hint:'Climb past the first three addresses and look back down the steps.'},
  {id:'stonecut',shelf:19,feature:33,title:'The cut plots',
    body:'Stone walls back the uphill plots. A clear passage runs between each wall and the rear elevation.',
    hint:'Follow the side lane behind a house and return to the front stair.'},
  {id:'hightown',shelf:19,feature:95,title:'Houses in the sky',
    body:'A shared stair links downhill streets to the upper homes. Each landing has its own numbered front paths.',
    hint:'Start on the eighth landing and follow the stairs to the summit station.'},
  {id:'burrow',shelf:20,feature:36,title:'A room under the hill',
    body:'The turf roof follows the uphill bench. A sunken court leaves the doorway open to the south.',
    hint:'Step through the stone portal, then circle round to walk on the planted roof.'},
  {id:'counterweight',shelf:20,feature:44,title:'Up the incline',
    body:'A counterbalanced railway climbs the hillside. Stepped running gear keeps the cabin floor level along the gradient.',
    hint:'Use the station sign and choose Ride F1 in Exploration.'},
  {id:'helix',shelf:20,feature:54,title:'One full turn',
    body:'A spiral climbs above the first approach. At the overlap there are two distinct road decks twelve metres apart.',
    hint:'Take one complete turn and watch the lower road pass beneath you.'},
  {id:'switchback',shelf:20,feature:60,title:'The high return',
    body:'A tight return bridge carries the climb over the through road. The lower route stays open beneath both ramps.',
    hint:'Follow the curve between the outer rails, then try the road underneath.'},
  {id:'skybeam',shelf:21,feature:42,title:'Above the beam',
    body:'The gold M2 rides on top of a concrete beam. A flight of steps at each station links the platform to the street.',
    hint:'Climb to the yellow boarding sign and select Ride M2 in Exploration.'},
  {id:'streetcar',shelf:21,feature:48,title:'The green tram',
    body:'A green tram shares the central boulevard. Raised platforms separate waiting passengers from the traffic lanes.',
    hint:'Find the T3 sign on the south side of the tracks and ride west.'},
  {id:'gondola',shelf:21,feature:43,title:'The long cable',
    body:'A suspended cabin crosses the city and climbs to the hill. Each span sags between its own pair of supports.',
    hint:'Board C4 at the south station. Watch the city recede below you.'},
  {id:'airlink',shelf:21,feature:49,title:'From gate to gate',
    body:'The automatic shuttle connects three airport halls. Both end stations serve the central concourse.',
    hint:'Ride A5 to the last terminal, then return to the intermediate stop.'},
  {id:'transfer',shelf:21,feature:50,title:'Three levels at Central',
    body:'A single walk links the underground market to the T3 street stop and the M2 platform eight metres above it.',
    hint:'Walk south to the market steps or climb west of Central for the monorail.'},
  {id:'vaults',shelf:21,feature:70,title:'The underground market',
    body:'Stairs descend to a barrel-lit arcade below the square. Eight shops have individual entrances off the lower passage.',
    hint:'Walk downstairs and step through a shop door beneath the street.'},
  {id:'underway',shelf:22,feature:47,title:'The buried crossroads',
    body:'Two roads meet seven metres below the park. The S1 runs through the junction, then sweeps over the sea.',
    hint:'Drive the Acorn Mini across the west portal stripe to start a 3.56 km lap. Brake before the bends.'},
  {id:'gatehouse',shelf:22,feature:53,title:'Through the gatehouse',
    body:'Two wings carry a shared upper floor across the road. An open portal separates the traffic lane from both entrances.',
    hint:'Walk through the arch and return through the side door.'},
  {id:'jetty',shelf:22,feature:37,title:'The projecting storey',
    body:'The upper workshop projects four metres past the recessed shopfront. A footpath follows the sheltered strip.',
    hint:'Stand beneath the overhang and look along the exposed joists.'},
  {id:'skybridge',shelf:22,feature:57,title:'Weavers crossing',
    body:'A glazed footbridge links the upper workshop doors. Below, a second path passes under the span.',
    hint:'Climb the stair in the gap and enter either workshop.'},
  {id:'pillars',shelf:22,feature:56,title:'The covered walk',
    body:'Paired columns carry the market roof. Open bays leave space to cross between the arcade and the square.',
    hint:'Walk through a gap between the columns and head towards the south gate.'},
  {id:'citadel',shelf:22,feature:99,title:'Four city gates',
    body:'Four gate openings interrupt a continuous stone circuit. Two streets cross inside the old quarter.',
    hint:'Pass through the south gate, turn at the square and leave by another gate.'},
  {id:'portico',shelf:23,feature:39,title:'Courts above courts',
    body:'Three open courts share a pair of stair flights. Each landing has a separate numbered workshop door.',
    hint:'Take the stair to number three and look down into the first court.'},
  {id:'highwalk',shelf:23,feature:46,title:'The two walks',
    body:'Two elevated walks cross a street at five and ten metres. The upper path continues to a planted roof.',
    hint:'Climb the court stairs and follow the higher walkway east.'},
  {id:'orchard',shelf:23,feature:40,title:'An orchard on the roof',
    body:'A broad stair rises to a rooftop garden. A parapet surrounds the fruit trees, benches and inhabited roof pavilion.',
    hint:'Climb the southern flight to the garden gate.'},
  {id:'care',shelf:23,feature:67,title:'The hospital courts',
    body:'The public forecourt faces a glazed entrance. A separate lane serves the wards and a rear court gives staff a private approach.',
    hint:'Follow the covered walk between the reception hall and the clinical wings.'},
  {id:'terraces',shelf:23,feature:68,title:'The home end',
    body:'Four radial aisles climb the stands from the perimeter gates. The southern approach leads directly back to the tram.',
    hint:'Enter through the south gate and climb to the upper seating ring.'},
  {id:'sanctuary',shelf:23,feature:69,title:'The twin cloisters',
    body:'A procession road links two planted courts, a vaulted hall and a pair of towers. Open arcades surround both gardens.',
    hint:'Walk the outer cloister to the tower door and cross to the second court.'},
  {id:'still',shelf:24,feature:62,title:'Behind the pipe racks',
    body:'A process yard stands behind two rows of tanks. Elevated pipe racks cross the service loop at marked clearances.',
    hint:'Walk under the pipe bridge towards the striped fractionating towers.'},
  {id:'furnace',shelf:24,feature:63,title:'The casting line',
    body:'Ore bays face a long melt shop. Paired sidings branch off the main goods line and rejoin beyond the rolling mill.',
    hint:'Follow the yellow crane rails past the material bays.'},
  {id:'crossdock',shelf:24,feature:65,title:'The long loading court',
    body:'Two distribution halls share a turning court. Every numbered bay has a straight approach and a route back to Freight Avenue.',
    hint:'Drive the loop and reverse towards one of the loading doors.'},
  {id:'weir',shelf:25,feature:81,title:'From the head gate',
    body:'A spring pond feeds raised channels on both sides of the road. Small turnouts serve all six fields by gravity.',
    hint:'Follow the water downhill from the head gate to a field.'},
  {id:'tailditch',shelf:25,feature:82,title:'Down the collector',
    body:'Plot drains feed a collector on each side. The last reach passes beneath the lane in a stone culvert.',
    hint:'Compare the open ditch with the dry road directly above the crossing.'},
  {id:'hawthorn',shelf:25,feature:83,title:'The hawthorn gate',
    body:'Hedges enclose each plot except for a single gate. The shared track crosses a supply ditch at the entrance.',
    hint:'Walk through a gate to see where the hedge stops and the rows begin.'},
  {id:'granges',shelf:25,feature:85,title:'Two farmyards',
    body:'A long dairy barn faces a paddock. North of it a grain farm groups its silos and open loading apron around a different yard.',
    hint:'Take the farm road north to compare the two working layouts.'},
  {id:'byre',shelf:25,feature:86,title:'Inside the paddock',
    body:'The gate opens onto a fenced paddock with a long feed rack, drinking trough and open-sided shelter.',
    hint:'Walk past the trough to the byre, then follow the animals back to the yard.'},
  {id:'millrace',shelf:25,feature:88,title:'The two mills',
    body:'Wind turns the sails on the bank. Beside it a headrace takes water from the river and a tailrace returns it below the wheel.',
    hint:'Walk upstream beside the wheel to see the split in the river.'},
  {id:'housekeys',shelf:0,title:'The open garage',
    body:'The shutter is up in Wrenwall. A car is parked between the workbench and the driveway, with fuel in the tank.',
    get hint(){return `Walk up to the car and press ${keyName('use')}. Take it out through the open shutter.`}},
  {id:'viaduct',shelf:0,title:'Through the pass',
    body:'The N-297 climbs out of the valley on a long viaduct. Follow the lit tunnel for 2.4 km through the mountain and slow down for the tight bends.',
    get hint(){return `Drive uphill in the Acorn Mini. Press ${keyName('lights')} for lights and ${keyName('cockpit')} for the view from the wheel.`}},
  {id:'rushhour',shelf:1,title:'After rush hour',
    body:'It’s eight in Loma Alta. The lights still change, but nobody’s waiting to cross.',
    get hint(){return `Follow the kerb to a parked car. Press ${keyName('use')} by the door to get in.`}},
  {id:'broadcast',shelf:1,title:'First broadcast',
    body:'A weak signal on Prince Road. In Survival, search the letterbox, bring the parts to the mast and hold the line for a minute.',
    hint:'Start in Survival. Take a spare bottle of water for whoever answers the call.'}
]

function districtFor(postcard,cards){
  return cards?.find(c=>postcard===c.id||postcard===districtKey(c,true))
}

export function savedTrip({postcard},buildings=globalThis.GAME_FILES?.buildings,districts=globalThis.GAME_FILES?.districts){
  if(!postcard)return
  return postcards.find(c=>c.id===postcard)??buildings?.find(c=>'building-'+c.id===postcard)??districtFor(postcard,districts)
}

// Start at the latest building or district on return. Browsing history stays local to
// the open album, and a new visit always starts in a separate save.
export function openAlbum(latest,buildings,districts){
  const page={card:postcards[0].id,survival:false}
  const building=latest?.postcard&&buildings?.find(c=>'building-'+c.id===latest.postcard)
  if(building)page.building=building.id
  const stop=latest?.postcard&&districtFor(latest.postcard,districts)
  if(stop){
    page.district=stop.id
    page.midnight=latest.postcard===districtKey(stop,true)
  }
  return page
}

export function tripState(files,id,survival,nonce){
  const item=postcards.find(c=>c.id===id)
  if(!item||!files[id])return null
  const saved=structuredClone(files[id].start)
  saved.nonce=nonce
  saved.mode=survival?'survival':'explore'
  saved.postcard=id
  const stamp=n=>String(n).padStart(2,'0')
  saved.records=[{time:stamp(Math.floor(saved.clock/60)%24)+':'+stamp(Math.floor(saved.clock)%60),day:1+Math.floor(saved.clock/1440),
    text:'Arrived in '+saved.town+' · '+item.title+'. '+item.hint}]
  if(survival){
    delete saved.climateControl
    saved.bag.lantern??=1
    if(id==='broadcast'){
      // The nonce fixes the relay, population and weather. A fresh slot
      // keeps repeated runs independent, even in the same browser.
      saved.nonce=files[id].start.nonce
      saved.slot=crypto.randomUUID()
      saved.rules={...standardRules}
    }
  }
  return saved
}

// This history belongs to the open album. A new visit or a deep link
// starts with an empty history, without writing to any survivor's save.
export function browseAlbum(data,cmd,key,formations,buildings=[],districts=[]){
  if(cmd==='districtTime'){
    if(data.district)data.midnight=!data.midnight
    return
  }
  if(cmd==='buildingView'){data.inside=!data.inside;return}
  if(cmd==='sectionCard'){data.profile=!data.profile;return}
  if(cmd==='tripMode'){data.survival=key==='survival';return}
  const seen=data.seen??=new Map()
  const current=postcards.find(t=>t.id===data.card)
  if(current){
    seen.set(current.shelf,current.id)
    seen.set(current.shelf<13?'mainland':'isles',current.id)
  }
  const old=formations?.find(c=>c.model===data.model)
  if(old){
    const page={model:old.model,profile:data.profile}
    seen.set('family:'+old.family,page)
    seen.set('landforms',page)
  }
  const building=buildings.find(c=>c.id===data.building)
  if(building){
    seen.set('group:'+building.group,building.id)
    seen.set('buildings',building.id)
  }
  const stop=districts.find(c=>c.id===data.district)
  if(stop){
    seen.set('region:'+stop.region,stop.id)
    seen.set('districts',stop.id)
  }
  if(cmd==='districtCard'||cmd==='districtGroup'){
    const target=key?districts.find(c=>c.id===key):districts[0]
    if(!target)return
    const saved=cmd==='districtGroup'?seen.get('region:'+target.region):!key&&seen.get('districts')
    data.district=saved||target.id
    delete data.building
    delete data.model
    return
  }
  if(cmd==='buildingCard'||cmd==='buildingGroup'){
    const target=buildings.find(c=>c.id===key)??buildings[0]
    if(!target)return
    const saved=cmd==='buildingGroup'?seen.get('group:'+target.group):!key&&seen.get('buildings')
    delete data.district
    data.building=saved||target.id
    delete data.model
    return
  }
  if(cmd==='surveyCard'||cmd==='surveyFamily'){
    const target=formations.find(c=>c.model===key)??formations[0]
    if(!target)return
    const saved=cmd==='surveyFamily'?seen.get('family:'+target.family):!key&&seen.get('landforms')
    delete data.building
    delete data.district
    data.model=saved?.model??target.model
    data.profile=saved?.profile??false
    return
  }
  const remembered=cmd==='volume'?seen.get(+key===13?'isles':'mainland'):seen.get(+key)
  const next=cmd==='pickCard'?postcards.find(t=>t.id===key):
    postcards.find(t=>t.id===remembered)??postcards.find(t=>t.shelf===+key)
  if(!next)return
  delete data.model
  delete data.building
  delete data.district
  data.card=next.id
}

export function revealFormation(host){
  const strip=host.querySelector('.surveySpread .tripThumbnails')
  const card=strip?.querySelector('[aria-pressed=true]')
  if(!card||strip.scrollHeight<=strip.clientHeight)return
  // Move only the thumbnail list. Keep focus on the family picker or
  // the section toggle when either of those caused the new page.
  const top=card.offsetTop,bottom=top+card.offsetHeight
  if(top<strip.scrollTop||bottom>strip.scrollTop+strip.clientHeight)
    strip.scrollTop=top-(strip.clientHeight-card.offsetHeight)/2
}

export function galleryHTML({card,survival,model,profile,building,inside,district,midnight},files,formations,buildings,districts){
  if(district&&districts?.length)return districtAlbum(districts,district,midnight,!!formations?.length,!!buildings?.length)
  if(building&&buildings?.length)return buildingAlbum(buildings,building,inside,!!formations?.length,!!districts?.length)
  if(model&&formations?.length)return landformAlbum(formations,model,profile,!!buildings?.length,!!districts?.length)
  const main=postcards.find(t=>t.id===card)||postcards[0]
  const {start,picture}=files[main.id]
  const index=postcards.indexOf(main)+1
  const isles=main.shelf>=13
  const shelves=collections.map((name,i)=>({name,i})).filter(({i})=>isles===(i>=13))
  const choices=shelves.map(({name,i})=>
    `<option value="${i}"${main.shelf===i?' selected':''}>${esc(name)}</option>`).join('')
  const tabs=shelves.map(({name,i})=>
    `<button data-do="shelf:${i}" aria-pressed="${main.shelf===i}">${esc(name)}</button>`).join('')
  const strip=postcards.filter(t=>t.shelf===main.shelf).map(t=>
    `<button class="tripThumb" data-do="pickCard:${t.id}" aria-pressed="${main===t}"><img alt="" src="${files[t.id].picture}"><span>${esc(t.title)}</span></button>`).join('')
  const mode=(active,id,name)=>`<button data-do="tripMode:${id}" aria-pressed="${active}">${icon(id==='survival'?'camp':'compass')} ${name}</button>`
  return `<div class="tripSpread">
    <div class="tripPage" aria-live="polite">
      <div class="tripPrint">
        <img alt="${esc(main.title)} in ${esc(start.town)}" src="${picture}">
        <div class="tripPlace">${esc(start.town)}<span>${main.feature?'Chart '+String(main.feature).padStart(3,'0'):'№ '+String(index).padStart(2,'0')}</span></div>
      </div>
      <div class="tripCopy"><h3>${esc(main.title)}</h3><p>${esc(main.body)}</p><small>${icon('star',16)} ${esc(main.hint)}</small></div>
    </div>
    <div class="tripAlbum">
      ${albumTabs(isles?'volume:13':'volume:0',formations?.length,buildings?.length,districts?.length)}
      <div class="tripSwitch tripShelves" role="group" aria-label="Places">${tabs}</div>
      <label class="tripSelect">Places<select id="tripShelf">${choices}</select></label>
      <div class="tripThumbnails">${strip}</div>
    </div>
  </div>
  <div class="tripFooter">
    <div class="tripSwitch">${mode(!survival,'explore','Exploration')}${mode(survival,'survival','Survival')}</div>
    <p aria-live="polite">${survival?'Infected and survival needs are active.':'No infected or lethal needs.'}<br>Starts a separate save.</p>
    ${button('visit:'+main.id,'Start here','play','primary')}
  </div>`
}

