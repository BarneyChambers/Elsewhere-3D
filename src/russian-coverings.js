import {fabricFor} from '../Elsewhere/src/fabric.js'
import {householdBrief} from '../Elsewhere/src/dwellings.js'
import {scale} from './geo.js'
import {T} from './surfaces.js'
import {cottageOutline} from './russian-cottages.js'
import {loftFinish} from './russian-dormers.js'
import {brickStack,commonFlue,flueSite,shopStack} from './russian-flues.js'
import {stoveOutlet,stoveStack} from './russian-stoves.js'

// Merchant streets keep runs of green painted standing seam. Replacements
// on timber houses can pick up a red, pine or blue enamel from the yard.
const green=[0x335b51,0x446858,0x366951,0x426e64,0x506d60]
const zinc=[0x69747a,0x7b8589,0x86928f,0x6c797e,0x85888b]
const oxide=[0x7e433b,0x843c38,0x835042,0x915340,0x77423b]
const enamel=[0x7f3739,0x2d6253,0x8c463b,0x345669,0x3b674e,0x585965]
const slate=[0x4f535a,0x475360,0x58616e,0x434d55,0x555767]
const clay=[0x974e39,0x844438,0x965444,0x89483d,0x915542]
const fired=[0x885144,0x7a453d,0x845246,0x8d5c4d,0x78473d]
const concrete=[0x848684,0x8c8d8b,0x7a8083,0x878b89,0x777c7f]
const felt=[0x494e50,0x454b4c,0x535658,0x4e5053,0x545758]

function sheet(a,replaced){
  const {district,form}=a.quarter
  const run=(a.block>>>6)%5
  if(district==='timber'&&form==='cottage'){
    if(replaced)return enamel
    return run<3?zinc:run===3?oxide:green
  }
  if(district==='perimeter'&&(form==='merchant'||run<3))return green
  return run<2||replaced?zinc:oxide
}

export function russianCover(f,a,plan){
  const {quarter,block,seed}=a
  if(quarter.district==='foundry')return
  const kind=f.tags['roof:material']||(plan.rise?'metal':'concrete')
  // Retain copper, uncommon coverings and the fallback deck on an
  // irregular wing where no pitched roof could be fitted.
  if(!plan.rise&&kind!=='concrete')return
  if(!['metal','slate','roof_tiles','concrete'].includes(kind))return
  const fabric=fabricFor(f.tags),record=fabric??householdBrief(f.tags)
  const replaced=record?.renovated||record?.year>=1992
  const wear=record?.wear??.18
  let stock,skin
  if(kind==='metal'){
    stock=sheet(a,replaced)
    skin=T.seam
  }else if(kind==='slate'){
    stock=slate
    skin=T.roof
  }else if(kind==='roof_tiles'){
    stock=!replaced&&record?.year<1960?fired:clay
    skin=T.clay
  }else{
    // A patched bitumen membrane covers older concrete apartment decks.
    const apartment=quarter.district==='estate'||quarter.form==='walkup'
    const membrane=apartment&&record?.year<1992&&!replaced
    stock=membrane?felt:concrete
    skin=membrane?T.tarRoof:T.concrete
  }
  const repair=replaced||seed%5===0?seed>>>12:0
  const paint=stock[((block>>>17)+repair)%stock.length]
  const chalk=kind==='slate'||kind==='roof_tiles'
  const finish={skin,colour:scale(paint,.955+.014*((seed>>>8)%8)+wear*(chalk?.125:-.148))}
  if(!plan.rise)return finish
  const {district,form}=quarter
  const loft=!plan.shell&&!plan.pyramid
  if(['mansion','row','walkup','cottage'].includes(form)){
    const site=flueSite(f,a,plan,fabric)
    if(site){
      finish.hearth=site
      finish.flues=commonFlue
      finish.outline=cottageOutline
    }
  }
  if(district==='timber'&&form==='cottage'){
    finish.gable=a.c
    if(!loft){
      // A swept or pyramidal pitch has no attic survey. Its mapped brick
      // outlet is still built at the centre of the main pitch.
      if(fabric?.outlet==='pots'||fabric?.outlet==='stack'){
        finish.pots=true
        finish.outline=cottageOutline
      }
      return finish
    }
    finish.outline=cottageOutline
    finish.stack=stoveStack
    if(record?.outlet==='stack')finish.outlet=stoveOutlet
  }else if(district==='perimeter'&&['merchant','mansion','market'].includes(form)||
    district==='estate'&&(form==='row'||form==='walkup')||district==='timber'&&form==='walkup'){
    finish.gable=a.c
    if(fabric?.outlet==='pots'||fabric?.outlet==='stack')finish.pots=true
    if(fabric?.outlet==='pots'&&plan.span>=5.4&&(form==='market'||form==='merchant'))finish.outlet=shopStack
    // On commercial lots only the central flue is fixed by the survey.
    if(loft&&['mansion','row','walkup'].includes(form))finish.stack=brickStack
    if(finish.pots||finish.stack)finish.outline=cottageOutline
  }
  if(loft&&finish.outline)loftFinish(finish,a)
  return finish
}
