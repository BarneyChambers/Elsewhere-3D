import {cityAt} from './regions.js'
import {parkPlan} from './park-plans.js'
import {russianPark} from './russian-park.js'
import {russianPaving} from './russian-park-paving.js'
import {chineseCourt} from './chinese-park-courts.js'
import {parkPaving as chinesePaving} from './chinese-park-paving.js'
import {arabianPark} from './arabian-park.js'
import {arabianPaving} from './arabian-park-paving.js'

const styles={
  ru:{court:russianPark,paving:russianPaving},
  zh:{court:chineseCourt,paving:chinesePaving},
  ar:{court:arabianPark,paving:arabianPaving},
}

// Look up the park's town even on a border. Keep a plain plan so the
// ground pass can repeat the same inlay in either neighbouring sector.
export function parkCourt(tile,lot){
  if(!tile.world?.terrainAt)return
  const city=cityAt(tile.world,lot.id,lot.p[0])
  if(!city||!Object.hasOwn(styles,city.lang))return
  const plan=parkPlan(tile,lot)
  if(!plan)return
  plan.lang=city.lang
  ;(tile.gardenCourts??=[]).push(plan)
  styles[city.lang].court(tile,plan,city,lot)
}

export function parkPaving(ctx,plan,o,colour,paving){
  styles[plan.lang].paving(ctx,plan,o,colour,paving)
}
