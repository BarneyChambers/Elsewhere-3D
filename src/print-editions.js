import {add} from './geo.js'
import {T} from './surfaces.js'
import {branchName} from './regional-signs.js'
import {LabelAtlas} from './label-atlas.js'

// The illustrations keep their original print register. Replace the title
// rectangle, leaving the ship, fruit, radio tower and train on the same stock.
const films={
  zh:['深海惊魂','旭日橙汁','午夜电波','夜行特快'],
  ru:['АЛАЯ БЕЗДНА','СОЛНЕЧНЫЙ СОК','МЁРТВЫЙ ЭФИР','НОЧНОЙ ЭКСПРЕСС'],
  ar:['أعماق القرمز','عصير الشروق','انقطاع البث','قطار الليل']
}
const lines={
  zh:['惊险巨片','鲜榨橙汁','午夜场','穿越雪山','汽车维修','空中观光','自行车行','现磨咖啡','人像摄影','长途运输','果园直送','收音机专卖'],
  ru:['ПРИКЛЮЧЕНИЯ','СВЕЖИЙ АПЕЛЬСИН','НОЧНОЙ СЕАНС','ПУТЕШЕСТВИЯ','АВТОСЕРВИС','ПОЛЁТЫ','ВЕЛОМАСТЕРСКАЯ','КОФЕЙНЯ','ФОТОСТУДИЯ','ПЕРЕВОЗКИ','ФРУКТЫ','РАДИОТЕХНИКА'],
  ar:['مغامرات البحر','برتقال طازج','عرض منتصف الليل','رحلات الجبال','صيانة السيارات','جولات جوية','دراجات هوائية','بن محمص','صور شخصية','نقل البضائع','من البستان','أجهزة الراديو']
}
// The short trading name sits above the line of business on small signs.
const trade=['ЛУЧ','БУРЕВЕСТНИК','КОМЕТА','МЕДНЫЙ ЧАЙНИК','СКВОРЕЦ','СЕВЕРНЫЕ','РАССВЕТ','СОВА']
// Fraction of the top left occupied by lettering, then paper and ink.
const filmsCut=[[1,.344,0x125163,0xffdd75],[1,.336,0xa43117,0xffecbc],[1,.346,0x281c28,0xffb737],[1,.24,0x16314c,0xffcf6e]]
const shopCut=[[.622,.66,0xa32a12,0xffedb9],[.518,.524,0x06517c,0xffefce],[1,.866,0x172542,0xffedb2],
  [.603,.61,0x78241e,0xffca7c],[.548,.552,0x204d68,0xffefd5],[.618,.592,0xf4bd72,0x152c49],
  [.646,.587,0x264427,0xffdd5d],[.603,.524,0x28203b,0xffdcae]]

// Keep the title type on the ordinary sector sheet. Allocate after street
// names, doors and routes so an advert cannot evict a direction sign.
export function localEditions(tile){
  const lang=tile.district?.lang
  if(Object.hasOwn(films,lang))tile.base.edition=tile.near.edition={lang,prints:[]}
}
export function localPrint(mesh,p,u,y,w,index,tint,wide){
  const [,top]=(wide?shopCut:filmsCut)[index]
  const h=w*(wide?.5:1.5),stock=wide?T.illustration:T.bill
  const du=wide?.484:.496,dv=wide?.236:.496
  const ox=(wide?.008:.002)+(index%2)*.5
  const oy=wide?.757-Math.floor(index/2)*.25:index<2?.502:.002
  // Keep one rectangle in the original assembly order. Offsets stored
  // against nearby breakable objects must still refer to their vertices.
  // The old Comet sheet showed a motorcar. Retain the shooting star as
  // a ribbon below a bicycle illustration on the cycle shop's own sign.
  if(wide&&index===2)mesh.panel(p,u,y,w,h*(1-top),tint,stock,du*.37,dv*.26,ox+du*.627,oy+dv*.728)
  else mesh.panel(p,u,y,w,h*(1-top),tint,stock,du,dv*(1-top),ox,oy)
  mesh.edition.prints.push({mesh,p,u,y,w,h,index,tint,wide,du,dv,ox,oy})
}
function editionCell(sheet,lang,index,wide,w,h){
  const [left,top,bg,ink]=(wide?shopCut:filmsCut)[index]
  const head=wide?branchName(lang,index):films[lang][index]
  const style={ink,edition:lang,strap:lines[lang][index+(wide?4:0)],glow:true}
  if(wide&&lang==='ru')style.head=trade[index]
  if(wide&&index===2)style.cycle=true
  return sheet.place(head,bg,w*left/(h*top),style)
}

// Rooms can enter view independently. Reserve each possible film and
// trading name once so later rooms can use the already painted texture.
export function reserveEditions(sheet,lang){
  for(const wide of [false,true]){
    const cuts=wide?shopCut:filmsCut
    for(let index=0;index<cuts.length;index++)
      if(!editionCell(sheet,lang,index,wide,1,wide?.5:1.5))return false
  }
  return true
}
export function printEditions(tile){
  const edition=tile.base.edition
  if(!edition?.prints.length)return
  const {lang,prints}=edition
  const sheet=tile.labelAtlas??=new LabelAtlas(tile.labels)
  for(const {mesh,p,u,y,w,h,index,tint,wide,du,dv,ox,oy} of prints){
    const [left,top,bg]=(wide?shopCut:filmsCut)[index]
    const cell=editionCell(sheet,lang,index,wide,w,h)
    // One continuous face. The title and the two crops have shared edges.
    const mid=add(p,u,w*(left-1)*.5),base=y+h*(1-top)
    if(left<1)mesh.panel(add(p,u,w*left*.5),u,base,w*(1-left),h*top,tint,T.illustration,du*(1-left),dv*top,ox+du*left,oy+dv*(1-top))
    if(cell)tile.signPanel(cell,mid,u,base,w*left,h*top,1,cell.style,mesh)
    else mesh.panel(mid,u,base,w*left,h*top,bg,T.awning,8,1)
  }
  prints.length=0
}
