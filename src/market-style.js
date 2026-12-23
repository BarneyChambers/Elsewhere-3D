import {arabianMarket} from './arabian-market.js'
import {merchants} from './souq.js'
import {russianMarket} from './russian-market.js'
import {chineseMarket} from './chinese-market.js'

// The seller ID and trade record are shared by all languages. Change
// only the lettering fixed to the stall, never the name used by loot.
const names={
  ar:merchants,
  zh:{grocery:'晨光果品',bakery:'每日面包',florist:'山野花坊',books:'纸月书屋',
    clothes:'新风服饰',electronics:'时光电器',hardware:'铜木五金',coffee:'夜猫咖啡'},
  ru:{grocery:'ОВОЩИ И ФРУКТЫ',bakery:'ХЛЕБ',florist:'ЦВЕТЫ',books:'КНИГИ',
    clothes:'ОДЕЖДА',electronics:'ЭЛЕКТРОНИКА',hardware:'ХОЗТОВАРЫ',coffee:'КОФЕ'}
}
export function marketTitle(lang,seller,name){
  return names[lang]?.[seller]||name.toUpperCase()
}

// Resolve once per square, including the portions in neighbouring sectors.
// A regional roof uses the same four posts and the market's own counter.
// A goods callback returns true after replacing the shared display.
export function marketStyle(city,medina,theme){
  const lang=city?.lang
  const style={lang,medina,theme}
  if(lang==='zh')return {...style,...chineseMarket(city,theme)}
  if(lang==='ru')return {...style,...russianMarket(theme)}
  if(lang==='ar')return {...style,...arabianMarket(city,medina,theme)}
  return style
}
