import {fabricFor} from '../Elsewhere/src/fabric.js'
import {householdBrief} from '../Elsewhere/src/dwellings.js'
import {scale} from './geo.js'
import {laneFinish} from './chinese-village-roofs.js'
import {T} from './surfaces.js'

// Neighbours buy the same firing of paired pan and cover tiles. A dark
// ridge and coping stay in place when the slopes below are re-covered.
const tile={
  smoke:[0x393b3c,0x414449,0x444340,0x383c41],
  ink:[0x323d46,0x3c4a51,0x354148,0x3a4245],
  moss:[0x414f49,0x4b534a,0x454e4d,0x50574d],
  ash:[0x55524c,0x525045,0x5d5954,0x524f4e],
  brick:[0x8d503e,0x965342,0x7f4b40,0x815040]
}
const slate={
  blue:[0x445567,0x495663,0x465667,0x515c68],
  wet:[0x3e5556,0x4a5c5c,0x3f5055,0x4a5855],
  grey:[0x565555,0x5e5a59,0x575c5e,0x615c59]
}
const steel={
  zinc:[0x747f84,0x6b747c,0x737d7c,0x7b7f83],
  worn:[0x69625e,0x69564c,0x666467,0x7b6559],
  paint:[0x3e6884,0x3f7482,0x516f82,0x506487],
  river:[0x47585f,0x43575e,0x526360,0x485965]
}
const deck={
  cement:[0x90918c,0x959896,0x878d90,0x959490],
  light:[0xb9b9ae,0xc1c2bc,0xb6b9b7,0xb5b5ad],
  damp:[0x7e8985,0x7e8a89,0x898e8a,0x7c8180],
  dust:[0xa79f91,0xb5a999,0xa19b90,0xb3ab9f]
}

export function chineseCover(f,a,plan){
  const t=f.tags,{quarter:{district},city,seed,block}=a
  if(district==='mill'||t.building==='industrial'||t.building==='warehouse'||t['building:split_level']==='yes')return
  const fabric=fabricFor(t),record=fabric??householdBrief(t)
  const material=t['roof:material']||record?.cover||(plan.rise?'roof_tiles':'concrete')
  const fresh=record?.renovated||record?.year>=1995
  const old=record?.year<1960&&!fresh
  const cold=city.frozen||city.mountain
  const wet=city.humid||record?.wet>.69
  const shore=district==='quay'||city.port||record?.coast
  const homes=district==='gardens'||district==='workUnits'
  let stock,skin
  if(material==='roof_tiles'){
    // Brick-red replacements come in runs along newer estate streets.
    // Village gables and quay rows retain the small grey tile courses.
    const red=homes&&!old&&(district==='workUnits'||(block>>>4)%3===0)
    skin=red?T.clay:T.greyTile
    stock=red?tile.brick:wet&&!fresh?tile.moss:city.arid?tile.ash:
      cold||shore||fresh?tile.ink:tile.smoke
  }else if(material==='slate'){
    skin=T.roof
    stock=cold?slate.blue:wet||shore?slate.wet:slate.grey
  }else if(material==='metal'){
    skin=T.seam
    stock=fresh&&(homes||district==='arcade')?steel.paint:
      a.lane||a.quay?steel.river:old&&!shore?steel.worn:steel.zinc
  }else if(material==='concrete'){
    skin=T.concrete
    stock=city.arid?deck.dust:fresh&&(!cold||city.hot)?deck.light:
      wet||shore&&!fresh?deck.damp:deck.cement
  }else return

  // A roof can be newer than the house. Let a replacement come from
  // another batch, while the original rows weather at different rates.
  const batch=((block>>>11)+(fresh?seed>>>8:0))%stock.length
  const wear=record?.wear??0
  const fade=material==='roof_tiles'?.164:-.133
  const value=.93+.01*((seed>>>15)%11)+(fresh?.085:old?-.036:0)+wear*fade
  return laneFinish(a,plan,{skin,colour:scale(stock[batch],value)},fabric)
}
