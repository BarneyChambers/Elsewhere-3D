import {LabelAtlas,signHeight,signWidth} from './label-atlas.js'
import {T} from './surfaces.js'
import {undergroundSigns} from './underworld-signs.js'

// The station can serve a ferry, coach or train. Use a common departure
// heading for all three. Aspect ratios give each script its own spacing.
const printed=[
  ['ru','ОТПРАВЛЕНИЕ',4.08,6.51,0x183b32],
  ['zh','出发时刻表',2.36,4.83,0x193e63],
  ['ar','المغادرة',2.45,3.96,0x123e48]
]
const entries=[],atlas=new LabelAtlas(entries),captions=new Map()
for(const [lang,title,short,long,paint] of printed){
  const print=(text,c,aspect,ink)=>atlas.place(text,c,aspect,{ink,rtl:lang==='ar'})
  captions.set(lang,{
    booth:print(undergroundSigns[lang].tickets,paint,short,0xffefce),
    times:print(title,0x171d1d,long,0xffdf91)
  })
}

// Interiors appear and retire separately from street tiles. Share one
// row in the ordinary mesh material, with no sector references or new
// draw calls. If canvas creation fails, retain the old painted letters.
export class TicketSheet{
  constructor(paint){
    this.paint=paint
    this.signs={value:null}
  }
  forRoom(room){
    if(room.workplace?.kind!=='transit'||this.failed)return
    const pair=captions.get(room.marketRegion)
    if(!pair)return
    if(!this.signs.value){
      try{this.signs.value=this.paint(entries)??null}catch{this.signs.value=null}
      this.failed=!this.signs.value
    }
    if(this.signs.value)return pair
  }
  restore(){
    this.failed=false
    if(this.signs.value)this.signs.value.needsUpdate=true
  }
  reset(){
    this.signs.value?.dispose()
    this.signs.value=null
    this.failed=false
  }
}

// The rear of a free-standing timetable has its own inward-facing frame.
// Both signs use the same half-texel inset as the platform nameboards.
export function ticketCaption(g,cell,z,b,width,height){
  const h=Math.min(height,width/cell.aspect)
  const ox=(cell.x+.5)/signWidth,oy=1-(cell.y+signHeight-.5)/signWidth
  g.m.panel(g.q(0,z),g.u,g.y+b-h*.5,h*cell.aspect,h,0xffffff,T.sign,
    (cell.span-1)/signWidth,(signHeight-1)/signWidth,ox,oy)
}
