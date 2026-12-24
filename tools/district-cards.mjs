// Photos are HUD-free frames from the same Explore arrivals as the cards.
// Repack a review folder with node tools/district-cards.mjs <folder> [id ...].
import {mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {districtVisits} from '../src/district-visits.js'

const regions={zh:'Chinese',ru:'Russian',ar:'Arabic',en:'English villages'}
const captions=[
  ['district-zh','Three crowns','Look straight up from the corner. The nearest towers step back in tiers while the one across the street ends in a point.'],
  ['skyline-zh','Glass avenue','Follow the blue glass down the avenue. The brick houses at the crossing give way to a wall of towers.'],
  ['rail-zh','Station clock','Look for the red station under the green tiled roof. The clock has a face for each approach.'],
  ['village-zh','Old street','Follow the paving stones past red doorways. Look under the eaves for bundles of produce hung out to dry.'],
  ['waterfront-zh','Canal walk','Cross the little stone bridge between timber houses. Follow the water to see the backs of the shops.'],
  ['pavilion-zh','Park pavilion','A red pavilion stands just off the path. Look up through the trees at the four corners of its tiled roof.'],

  ['district-ru','High windows','Look past the wires at the broad glass tower. Turn along its base to see the pointed roof behind it.'],
  ['skyline-ru','Green signs','Walk beneath the green shop signs. Across the road, the first tall roofs appear above the avenue.'],
  ['avenue-ru','Merchant row','Read the date over the central windows. Follow the shopfronts to compare the brick patterns on the next building.'],
  ['market-ru','Market clock','Head for the tall clock in the middle of the square. The stalls form a ring around its feet.'],
  ['lane-ru','Back gardens','Take the narrow path behind the shops. The low painted fences leave a view into each garden.'],
  ['garden-ru','Neighbourhood park','Find the star in the middle of the flower beds. The paths point towards the entrances of the surrounding flats.'],

  ['district-ar','Gold ribs','Look above the projecting wooden windows. The gold strips on the tower run all the way to the crown.'],
  ['skyline-ar','Bridge walk','Follow the green railing towards the tall towers. The low roofs on the left give a clear view of the skyline.'],
  ['square-ar','Friday square','Two slender minarets frame a turquoise dome. Cross the square for a closer look at the arches below it.'],
  ['souk-ar','Wind tower','Look above the shops for a square tower with open sides. A much taller neighbour rises behind it.'],
  ['metro-ar','Metro stairs','Look for the blue sign at the stairwell. Follow the arrows down to the platforms beneath the glass buildings.'],
  ['terrace-ar','Blue doorway','Find the blue door beside a flowering vine. Look for the little shaded terrace on the roof.'],

  ['village-en','Rose cottages','Follow the bend past the roses. Look for timber porches and clay chimney pots above the thatch.'],
  ['thatch-en','Under the eaves','Follow the hedge to the green door. The straw curves up over the little windows in the roof.'],
  ['parish-en','The parish clock','Take the path across the grass. Look up at the clock below the battlements, then find the headstones beside the church.'],
  ['inn-en','The White Hart','Look for the red telephone box beneath the inn sign. Pairs of dormers break the line of the slate roof.'],
  ['bridge-en','Church Lane bridge','Walk along the bank under the willow. Three stone arches carry the lane across the water.'],
  ['green-en','The village pump','Follow the path between the benches to the iron hand pump. Turn back for a view across the green.']
]
const dir=fileURLToPath(new URL('../assets/postcards/districts/',import.meta.url))
const photo=key=>join(dir,key+'.webp')
const inline=key=>'data:image/webp;base64,'+readFileSync(photo(key)).toString('base64')

export function districtCards(){
  return captions.map(([id,title,text])=>{
    const visit=districtVisits.get(id),lang=id.split('-').at(-1),region=regions[lang]
    if(!visit||!region||!districtVisits.has(id+'-night'))throw Error('Missing district pair for '+id)
    const {street,town}=visit
    return {id,lang,region,title,text,street,town,picture:inline(id),night:inline(id+'-night')}
  })
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [source,...ids]=process.argv.slice(2)
  if(!source)throw Error('Supply the directory of reviewed in-game views')
  const {default:sharp}=await import('sharp')
  mkdirSync(dir,{recursive:true})
  for(const id of ids.length?ids:captions.map(([key])=>key)){
    if(!captions.some(([key])=>key===id))throw Error('Unknown district '+id)
    for(const key of [id,id+'-night']){
      await sharp(join(source,key,'view.jpg')).resize(864,544)
        .webp({quality:81,effort:6}).toFile(photo(key))
    }
  }
}
