import {at,TAU} from './geo.js'
import {T} from './surfaces.js'

const blue=0x1e3f5b,red=0x9e3023,paper=0xefe4c9,ink=0x282d30,stamp=0x345687

// Pinned civil defence sheet. Retain the weathered rules, cropping out
// both the English heading and footer of the standard paper texture.
export function russianNotice(tile,q,u,flip,x,y){
  const m=tile.base,n=tile.near
  m.box(q(x,.061),y-.016,.421,.582,.124,blue,T.enamel,u,true)
  m.panel(q(x,.128),u,y,.395,.55,paper,T.limewash)
  m.panel(q(x,.132),u,y+.102,.367,.236,0xfff5de,T.paper,1,.442,0,.179)
  const line=(low,w,h,text,c,ink)=>tile.label?.(q(x,.136),u,y+low,w,h,text,c,flip,{ink})
  line(.438,.365,.084,'ЭВАКУАЦИЯ',red,paper)
  line(.354,.365,.063,'ПО СИГНАЛУ ТРЕВОГИ',paper,ink)
  line(.017,.365,.062,'РАДИО  88,4 МГц',blue,paper)
  for(const s of [-1,1])n.panel(q(x+s*.169,.141),u,y+.526,.013,.013,0xc7a565,T.brass)
  // Blue ink from the district office seal crosses the last two lines.
  const seal=(i,r)=>at(q(x+flip*(.124+Math.cos(i*TAU/12)*r),.137),y+.134+Math.sin(i*TAU/12)*r)
  for(let i=0;i<12;i++)n.quad(seal(i,.043),seal(i+1,.043),seal(i+1,.039),seal(i,.039),stamp)
  for(const k of [-1,0,1])n.panel(q(x+flip*.124,.137),u,y+.131+.009*k,k?.029:.047,.005,stamp)
}
