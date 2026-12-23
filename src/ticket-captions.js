import {LabelAtlas,signHeight,signWidth} from './label-atlas.js'
import {interiorWords} from './interior-words.js'
import {T} from './surfaces.js'
import {undergroundSigns} from './underworld-signs.js'

// The station can serve a ferry, coach or train. Use a common departure
// heading for all three. Aspect ratios give each script its own spacing.
const printed=[
  ['ru','ОТПРАВЛЕНИЕ',4.08,6.51,0x183b32],
  ['zh','出发时刻表',2.36,4.83,0x193e63],
  ['ar','المغادرة',2.45,3.96,0x123e48]
]

// Interior meshes share the ordinary material and a single texture.
// Keep existing cells at their pixel offsets as the atlas grows. Their
// UVs use the fixed atlas width and the shader reads the current height.
export class TicketSheet{
  constructor(paint){
    this.paint=paint
    this.signs={value:null}
    this.reset()
  }
  reset(){
    this.signs.value?.dispose()
    this.signs.value=null
    this.failed=false
    this.painted=0
    this.atlas=new LabelAtlas([])
    this.captions=new Map()
    this.scripts=new Map()
    for(const [lang,title,short,long,paint] of printed){
      const print=(text,c,aspect,ink)=>this.atlas.place(text,c,aspect,{ink,rtl:lang==='ar'})
      this.captions.set(lang,{
        booth:print(undergroundSigns[lang].tickets,paint,short,0xffefce),
        times:print(title,0x171d1d,long,0xffdf91)
      })
      this.scripts.set(lang,interiorWords(this.atlas,lang,count=>this.available(count)))
    }
    this.stationCount=this.atlas.entries.length
  }
  available(count){
    if(this.painted>=count)return true
    if(this.failed)return false
    // An allocation failure must leave previously drawn rooms legible.
    let texture
    try{texture=this.paint(this.atlas.entries)}catch{texture=null}
    if(!texture){this.failed=true;return false}
    const previous=this.signs.value
    this.signs.value=texture
    this.painted=this.atlas.entries.length
    if(previous!==texture)previous?.dispose()
    return true
  }
  forRoom(room,language=room.marketRegion){
    if(room.workplace?.kind!=='transit')return
    const pair=this.captions.get(language)
    if(pair&&this.available(this.stationCount))return pair
  }
  lettering(room,sector,coarse=false){
    const lang=room.marketRegion??sector?.roomLanguages?.[room.stairs?.id||room.id]
    const script=this.scripts.get(lang)
    // Street meshes keep the same wall art but omit detailed ticket desks.
    if(coarse)return script
    if(script)return {...script,captions:this.forRoom(room,lang)}
  }
  restore(){
    this.failed=false
    if(this.signs.value)this.signs.value.needsUpdate=true
  }
}

// The rear of a free-standing timetable has its own inward-facing frame.
// Both signs use the same half-texel inset as the platform nameboards.
export function ticketCaption(g,cell,z,b,width,height){
  interiorCaption(g.m,cell,g.q(0,z),g.u,g.y+b,width,height)
}

export function interiorCaption(m,cell,p,u,mid,width,height){
  const h=Math.min(height,width/cell.aspect)
  m.panel(p,u,mid-h*.5,h*cell.aspect,h,0xffffff,T.sign,...captionUV(cell))
}

export function captionUV(cell){
  return [(cell.span-1)/signWidth,(signHeight-1)/signWidth,
    (cell.x+.5)/signWidth,1-(cell.y+signHeight-.5)/signWidth]
}
