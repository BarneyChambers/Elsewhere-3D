import {chineseFrames} from './chinese-tower-frames.js'
import {boulevardRibs} from './arabian-towers.js'
import {exchangeRibs} from './russian-crowns.js'

// Both passes use the same outer profile. The detailed pass closes the
// returns, adds soffits and gives sun shades a second, folded face.
export function towerRibs(a,wall,face,detail){
  const {region}=a.quarter
  if(region==='zh')return chineseFrames(a,wall,face,detail)
  if(region==='ru')return exchangeRibs(a,wall,face,detail)
  if(region==='ar')return boulevardRibs(a,wall,face,detail)
}
