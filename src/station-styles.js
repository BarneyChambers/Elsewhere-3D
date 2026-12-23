import {chineseTickets} from './chinese-tickets.js'
import {chineseMetro} from './chinese-metro.js'
import {chineseRail,chineseBoard} from './chinese-rail.js'
import {undergroundSigns} from './underworld-signs.js'
import {cityAt} from './regions.js'
import {russianTickets} from './russian-tickets.js'
import {russianMetro} from './russian-metro.js'
import {russianBoard,russianRail} from './russian-rail.js'
import {arabianMetro} from './arabian-metro.js'
import {arabianTickets} from './arabian-tickets.js'
import {arabianRail,arabianRailBoard} from './arabian-rail.js'

// These words appear on signs. Stop names, route numbers, destination
// lists, interaction prompts and ticket records still come from the service.
const english={
  below:undergroundSigns.en,
  metro:'METRO',info:'LINE INFORMATION',trains:'↓   TRAINS',entrance:'↓    ENTRANCE',
  opened:year=>'Opened '+year,halt:'Halt',lines:n=>n+' lines',change:'Change here',
  terminus:'Terminus',rail:'Rail',ferry:'Ferry'
}
const russian={
  office:{text:'БИЛЕТНАЯ КАССА',width:3.91},
  below:undergroundSigns.ru,
  metro:'МЕТРО',info:'СХЕМА ЛИНИЙ',trains:'↓   К ПОЕЗДАМ',entrance:'↓    ВХОД',
  opened:year=>'Открыта в '+year+' г.',halt:'Ост. пункт',change:'Пересадка',
  terminus:'Конечная',rail:'Вокзал',ferry:'Паром',cabinet:'ИНВЕНТАРЬ',
  lines(n){
    const i=n%10
    return n+' '+(n%100>=11&&n%100<=14?'линий':i===1?'линия':i>=2&&i<=4?'линии':'линий')
  }
}
const chinese={
  office:{text:'售票处',width:1.88},
  below:undergroundSigns.zh,
  metro:'地铁',info:'线路图',trains:'↓   乘车',entrance:'↓    入口',
  opened:year=>year+'年开通',halt:'招呼站',lines:n=>n+'条线路',change:'换乘',
  terminus:'终点站',rail:'火车站',ferry:'渡口',cabinet:'设备箱'
}
const arabic={
  office:{text:'شباك التذاكر',width:2.77,rtl:true},
  below:undergroundSigns.ar,
  metro:'مترو',info:'خريطة الخطوط',trains:'↓   إلى القطارات',entrance:'↓    مدخل',
  opened:year=>'افتتحت عام '+year,halt:'موقف قطار',lines:n=>'عدد الخطوط '+n,change:'تبديل الخطوط',
  terminus:'نهاية الخط',rail:'قطارات',ferry:'عبّارة',cabinet:'معدات'
}

const standard={words:english}
const styles={
  ru:{words:russian,metro:russianMetro,rail:russianRail,board:russianBoard,hall:russianTickets},
  zh:{words:chinese,metro:chineseMetro,rail:chineseRail,board:chineseBoard,hall:chineseTickets},
  ar:{words:arabic,metro:arabianMetro,rail:arabianRail,board:arabianRailBoard,hall:arabianTickets}
}

export function stationDesign(city){
  return Object.hasOwn(styles,city?.lang)?styles[city.lang]:standard
}

// The station owns its identity even if its tracks, stair or second
// platform cross a sector edge. Geometry callbacks draw in the owner only.
export function stationStyle(tile,id,p){
  const city=tile.world?.terrainAt&&id?cityAt(tile.world,id,p):null
  return stationDesign(city??tile.district)
}
