import {at,inShape} from './geo.js'
import {T} from './surfaces.js'
import {ticketFinish,ticketRoof} from './chinese-ticket-roofs.js'

const red=ticketFinish.trim,jade=0x195446,ink=0x372e2b,stone=0x958574,gold=0xd8ad5f
const sides=[-1,1]

// Several passenger stops can share the same road. Read the tablet from
// the owner of this exact ticket-office parcel, never the nearest stop.
function owner(tile,{q,mid}){
  for(const s of tile.stations||[]){
    const building=tile.ids?.get(s.id+'/buildings/tickets')
    if(building&&inShape(q(mid,-1),building))return s.tags.name
  }
}

function wall(tile,w){
  const {q,u,y,top,front,mid,len,dw,cols=Math.max(1,Math.floor(len/2.7)),windows=[],flip}=w
  const m=tile.base,n=tile.near
  const plant=(batch,x,z,b,width,h,d,c,t)=>batch.box(q(x,z),b,width,h,d,c,t,u,true)
  const base=(a,b)=>{
    if(b-a<.186)return
    plant(m,(a+b)/2,.072,y-.048,b-a,.549,.163,stone,T.ashlar)
    plant(n,(a+b)/2,.099,y+.467,b-a,.081,.209,ink,T.slab)
  }
  if(front){
    base(0,mid-dw*.5-.241)
    base(mid+dw*.5+.241,len)
  }else base(0,len)

  // Frame each real pane outside the opening. The broad brick piers on
  // either side of the central door deliberately differ between stations.
  for(const {x,w:width,base:b,h} of windows){
    plant(m,x,.097,b-.115,width+.291,.109,.239,stone,T.dressedStone)
    plant(n,x,.083,b+h+.007,width+.256,.119,.193,jade,T.wood)
    for(const s of sides)n.panel(q(x+s*(width*.5+.091),.138),u,b,.071,h,red,T.wood)
    if(!front){
      plant(n,x,.096,b+h+.147,width+.409,.104,.263,red,T.wood)
      n.panel(q(x,.144),u,b+h+.263,width+.224,.176,jade,T.fret,width*2,1)
    }
  }
  const name=front&&owner(tile,w)
  for(let i=0;i<=cols;i++){
    const end=i===0||i===cols,x=end?i?len-.188:.188:i*len/cols
    if(front&&Math.abs(x-mid)<dw*.5+.398)continue
    if(windows.some(a=>Math.abs(x-a.x)<a.w*.5+.238))continue
    plant(m,x,.106,y+.218,.273,top-y-.533,.228,red,T.woodwork)
    plant(n,x,.145,y+.034,.37,.381,.309,stone,T.ashlar)
    plant(n,x,.171,y+.414,.317,.074,.272,ink,T.slab)
    plant(n,x,.142,top-.472,.329,.221,.292,jade,T.wood)
    plant(n,x,.116,top-.286,.457,.085,.409,gold,T.brass)
    if(name&&!end){
      plant(m,x,.238,y+1.128,.296,1.178,.062,jade,T.enamel)
      tile.label(q(x,.275),u,y+1.161,.253,1.108,name,jade,flip,{ink:0xffe9aa,vertical:true},true)
    }
  }
}

// Bronze fretwork around the illuminated sign and two short lanterns
// hang from the original canopy. Keep the centre clear of lamps, bars
// and tassels. The ticket counter and both queue approaches stay open.
function shade(tile,w,span,depth,width){
  const {q,u,mid,y}=w,m=tile.base,n=tile.near
  const a=width*.5+.147,b=span*.5-.164
  for(const s of sides){
    const x=mid+s*(a+b)*.5
    for(const h of [2.588,2.815])n.panel(q(x,depth+.069),u,y+h,b-a,.022,gold,T.brass)
    for(let i=0;i<6;i++){
      const px=mid+s*(a+(b-a)*(i+.5)/6)
      n.panel(q(px,depth+.071),u,y+2.618,.621,.173,gold,T.fret,3,1)
      n.box(q(px,depth-.004),y+2.484,.187,.093,.154,jade,T.wood,u,true)
    }
    const lantern=q(x,depth-.533)
    m.pole(lantern,y+2.198,.491,.021,ink,T.brass,5)
    m.pole(lantern,y+2.278,.306,.137,0xdf532b,T.enamel,8,.141)
    for(const h of [2.238,2.567])n.pole(lantern,y+h,.064,.155,gold,T.brass,8)
    for(const k of [-1,0,1]){
      const tip=h=>at(q(x+k*.073,depth-.662),y+h)
      n.beam(tip(2.281),tip(2.584),.008,gold,T.brass,4)
    }
  }
}

export const chineseTickets={finish:ticketFinish,roof:ticketRoof,wall,shade}
