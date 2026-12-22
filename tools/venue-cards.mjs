// One pair of photographs per real visit. The unedited source views are
// rendered in-game with the HUD hidden. Repack selected captures with
// node tools/venue-cards.mjs <review folder> [design ID ...].
import {mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {venues} from '../src/venues/sites.js'
import {buildingVisits} from '../src/venues/visits.js'

const dir=fileURLToPath(new URL('../assets/venues/',import.meta.url))
const captions=new Map()
function group(name,entries){
  for(const [id,text] of Object.entries(entries)){
    if(captions.has(id))throw Error('Duplicate building caption for '+id)
    captions.set(id,{group:name,text})
  }
}

group('Places of worship',{
  'bell-gable':'A single bell hangs above this little wayside chapel. Take a seat beneath the dark timber rafters.',
  stave:'Under the stacked timber roofs, two candle wheels light the green runner. Look for the organ beside the lectern.',
  parish:'Look for the parish clock above the green. The red banners hang from a gallery overlooking the nave.',
  basilica:'Find the twin spires, then follow the purple aisle to the rose window. Gold ribs trace the vault overhead.',
  onion:'Four small domes surround a taller central dome. A deep blue aisle divides the parquet floor below.',
  folded:'Light picks out the folds of the roof beside a slender concrete tower. Look for the green aisle inside.',
  friday:'Two tall minarets flank a turquoise dome. A pale aisle runs between the prayer rugs to a recessed niche.',
  'square-minaret':'A square tower rises beside a row of small domes. The tile floor shows through between the rows of rugs.',
  pagoda:'Count the four tiers above the roofline, then look for the brass gong across the timber floor.',
  'carved-temple':'Step beneath the carved towers and follow the rows of red mats to the lamp stand.'
})

group('Education and health',{
  observatory:'The small dome above the classrooms marks the astronomy school. Look for the tripod telescope inside.',
  ateliers:'A glass roof brings daylight into the art school. Find the study on the easel below.',
  conservatoire:'Organ pipes rise beside the school entrance. Inside, look for an upright piano with brass pedals.',
  botanical:'The long glasshouse crowns a school for growers. Look for the seedling trays in the classroom.',
  emergency:'Look for the medical cross through the trees, then follow the signs to the emergency ward and its supply cart.',
  children:'Inside the children’s ward, colourful toys and supplies share a low trolley beside the waiting area.',
  practice:'A narrow street entrance leads into the clinic. Find the curtains that screen off each treatment bay.',
  dental:'Walk past reception to the screened treatment bay. Look for the washbasin beside the examination bed.',
  optician:'Look closely at the paired lenses and frames set out behind the shop window.',
  chemist:'Open the door beneath the green cross and look along the dispensary shelves for medicine packets.'
})

group('Arts and public spaces',{
  reading:'Look for the skylight on the roof, then follow the book carts to a quiet seat.',
  cinema:'Rows of red seats face the screen. Take a seat and look for the mountains in the picture.',
  courthouse:'Pass under the pediment to find the judge’s bench facing the public seats.',
  planetarium:'A ring of small glass lenses circles the projector in the centre of the hall.',
  aquarium:'The fish sign marks the entrance. Look for the planted gravel beds beneath the glass tanks.',
  studio:'Follow the radio sign to the mixing desk. Look for the microphone arm above the faders.',
  'art-house':'Look through the freestanding prints for the setting sun reflected between two headlands.',
  pottery:'Find the potter’s wheel in the workshop. A clay vessel is still taking shape on the turntable.',
  bath:'A patterned blue border runs around the raised plunge bath. Walk round the edge to see the taps.',
  theatre:'Step past the marquee and find a seat facing the wooden stage and its red curtains.'
})

group('Sport and recreation',{
  gymnasium:'Step onto the timber court below the spectator balcony. Look at the woven net and the seams on the basketballs.',
  climbing:'Follow the coloured holds across the climbing wall. The blue crash mats run along its base.',
  boxing:'A raised ring fills the training room. Count the red and blue ropes between the corner posts.',
  bowling:'Follow the polished lanes towards the pins. The ball return sits alongside the approach.',
  dance:'Look for the twin practice rails in front of the tall mirrors.',
  arcade:'Find the upright cabinets beneath the neon sign. Look for the coloured buttons on the control decks.',
  skate:'Walk around the timber half pipe to see how the curved riding surface meets the two decks.',
  swimming:'Lane markers divide the narrow training pool. Look for the ladder at the end.',
  billiards:'There’s a game laid out on the green baize. Look along the cushions towards the cluster of balls.',
  fitness:'Find the bench beneath the barbell and the sets of weight plates stored beside it.'
})

group('Industry and freight',{
  'paint-works':'Look for the colour samples above the door. Inside, a ventilated spray booth stands on the workshop floor.',
  spares:'A pair of wheels marks the depot. Rows of replacement rims fill the storage racks.',
  'frame-shop':'The sawtooth roof lets daylight into a bicycle factory. Find the bare yellow frame on the assembly jig.',
  'cycle-depot':'Follow the cycle sign to the finished bicycles waiting on the warehouse stands.',
  sorting:'The clock and envelope mark the sorting office. Look for parcels lined up on the dispatch bench.',
  freight:'Look above the loading bays for the gantry. Straps hold the crates in place on the freight racks.',
  cannery:'Follow the line of tins beneath the filling hoppers inside the fruit works.',
  'cold-store':'The snowflake above the door marks a refrigerated warehouse. Crates of produce line the shelves.',
  'coil-shop':'Trace the wire from one copper spool to the next at the winding bench.',
  'signal-depot':'A line of dishes faces the sky. Look for the matching banks of radio equipment inside.'
})

group('Farms and workshops',{
  gambrel:'The steep lower slope makes room for hay beneath the roof. Look for the tied bales on the plank floor.',
  oast:'Look for the cowl above the hop kiln, then inspect the stacked drying trays.',
  dairy:'A steel tank rises above the milking parlour. Milk churns stand in a row against the tiled walls.',
  elevator:'The tall lift house marks this grain store across the fields. Look for the paired hoppers inside.',
  stable:'Follow the cross-braced door to the saddle stand. The stirrups hang beside the hay bales.',
  press:'Look for the great screw above the slatted fruit press and the iron hoops around its barrel.',
  mill:'Look for the sails above the fields, then find the wooden hopper above the heavy millstones.',
  honey:'Honey jars sit above the slatted hive boxes inside this small farm workshop.',
  nursery:'The greenhouse roof catches the light above a workbench filled with potted seedlings.',
  smokehouse:'Two flues rise above the stone walls. Strings of sausages hang from the curing rack.'
})

group('Town services',{
  bunker:'Start below ground at the shelter door. Beyond it are bunks, a water filter and a route back to the metro.',
  mall:'A fountain stands below the open gallery. Browse the ground-floor counters and take the stairs to the balcony.',
  police:'Follow the blue chequered sign to the dispatch desk. The monitors and radios share a single console.',
  firehouse:'Look below the crossed tools for the red entrance. The crew’s reflective coats and helmets are ready inside.',
  'post-office':'An envelope marks the post office. Look for the wooden pigeonholes stacked with letters.',
  bank:'Step beneath the portico and look for the handwheel on the heavy round vault door.'
})

group('Homes',{
  chalet:'Find the timber gable and its sheltered balcony. The wood panelling continues into the sitting room.',
  cottage:'A single storey of stone walls sits below a red tiled roof. Walk from the front room to the dining table.',
  villa:'Look above the shuttered windows for a planted roof terrace. The bright tiles inside pick up the colours of the façade.',
  townhouse:'A stepped brick parapet stands out above the entrance. Look for the framed prints in the living room.'
})

group('Field stations',{
  'seed-bank':'Twin glass roofs mark the seed bank. Step inside and look for the rows of sealed seed tins.',
  'wind-power':'Walk beneath the three blades to the blue door. The generator housing fills the centre of the workshop.',
  'solar-power':'Look for the tilted roof of dark panels. A bank of batteries and a charge meter stand inside.',
  'weather-station':'A wind vane and a faceted radar dome share the roof. Inside, three dials face the operator’s desk.',
  sawmill:'A tall dust collector rises above the timber walls. Follow the roller bed to the yellow saw guard.'
})

group('Travel and transport',{
  'air-cargo':'Find the blue sign where the two hangar roofs meet. A strapped freight container stands on the loading floor.',
  motel:'The first guest room is under the red 01 sign. A bedside lamp lights the striped coverlet.',
  'service-station':'Look for the arrow over the red shopfront. A drinks dispenser stands between the shelves by the counter.',
  refuge:'Head for the red roof above the snow. The radio and medical kit sit on a desk by the window.',
  tickets:'The clock faces the forecourt. Look for the two green ticket machines beside the counter inside.',
  ferry:'A curved glass roof rises above the landing. A model ferry and a pair of orange lifebuoys mark the ticket desk.',
  keeper:'Step into the lighthouse keeper’s cottage. A small brass telescope points towards the water.'
})

group('Market street',{
  bakery:'Look for the hanging pretzel on the brick wall. Three rows of loaves are baking behind the counter.',
  butcher:'A striped red awning shades the entrance. The butcher’s scales sit beside a rack of cleavers.',
  florist:'Find the glass roof above the green shopfront. A stand of potted flowers fills the front of the shop.',
  greengrocer:'Look for the tomato sign below the balcony. The produce is stacked in tiers of open wooden crates.',
  supermarket:'A blue shopping basket stands high above the roof. Follow the aisles back to the blue checkout.',
  gelato:'Look for a cone on a round sign. Step up to the chilled case to see the different flavours.'
})

group('Specialist shops',{
  bookshop:'Look for the open book above the door. Inside, a stepped wooden stand holds the new arrivals.',
  tailor:'Find the cotton reel above the purple awning. A dress on a mannequin stands beside the sewing machine.',
  barber:'Red, white and blue stripes run along the balcony. A single blue chair faces a mirror between the windows.',
  jeweller:'A gold diamond hangs outside the gallery. Four necklaces sit under the lights in a glass case.',
  electronics:'Blue lights mark the showroom entrance. Inside, a pair of tall speakers flank a wide screen.',
  laundrette:'Look for the bubbles on the blue shopfront. Two washing machines stand beside the clothes rail.',
  'cycle-shop':'A bicycle hangs above the red sign. Look for the green delivery bike with panniers in the showroom.'
})

group('Hotels and dining',{
  hotel:'Look for the key above the blue entrance. A trolley of suitcases stands beside the reception desk.',
  pub:'Find the green awning and the tankard sign. Two tapped barrels sit side by side in the bar.',
  coffeehouse:'Look beneath the striped brown awning. Three gauges sit above the cups on the espresso machine.',
  restaurant:'Warm red trim runs along the shopfront. Two lamps keep the food hot at the kitchen counter.',
  'jazz-bar':'A musical note marks the purple doorway. Find the red drum kit and cymbals between the tables.'
})

const photo=(id,view)=>join(dir,id+'-'+view+'.webp')
const inline=(id,view)=>'data:image/webp;base64,'+readFileSync(photo(id,view)).toString('base64')
export function venueCards(){
  return venues.map(({id,title})=>{
    const visit=buildingVisits.get('building-'+id),caption=captions.get(id)
    if(!visit||!caption)throw Error('Missing building visit or caption for '+id)
    return {id,title,...caption,seed:visit.seed,point:visit.point,
      picture:inline(id,'approach'),inside:inline(id,'inside')}
  })
}

// Use a closer view where adjoining buildings share a long shopfront.
const closeViews=new Set([
  'seed-bank','practice','dental','optician','chemist','cinema','courthouse','planetarium','aquarium',
  'studio','art-house','pottery','bath','theatre','climbing','boxing','bowling','dance','arcade',
  'skate','swimming','billiards','fitness','police','firehouse','post-office','bank',
  'bakery','butcher','greengrocer','gelato','bookshop','tailor','barber','jeweller','electronics','laundrette',
  'pub','coffeehouse','restaurant','jazz-bar'
])
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {default:sharp}=await import('sharp')
  const [source,...ids]=process.argv.slice(2)
  if(!source)throw Error('Supply the directory of reviewed in-game views')
  mkdirSync(dir,{recursive:true})
  for(const id of ids.length?ids:venues.map(v=>v.id)){
    if(!captions.has(id))throw Error('Unknown building '+id)
    for(const view of ['approach','inside']){
      const frame=view==='inside'?'inside':id==='solar-power'?'roof':closeViews.has(id)?'entrance':'scene'
      await sharp(join(source,id,frame+'.png')).resize({width:584})
        .webp({quality:77,effort:5}).toFile(photo(id,view))
    }
  }
}
