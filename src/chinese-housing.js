import {entryLight} from './chinese-entry-lights.js'
import {rowHood} from './chinese-row-doors.js'
import {unitBays,unitGallery,unitLanding} from './chinese-walkups.js'
import {estateCap} from './chinese-estate-caps.js'
import {estateWings,balconyBase,beamDrop} from './chinese-estate-wings.js'
import {entranceCap,garageHead,lowerGallery} from './chinese-estate-street.js'
import {estateBelt,estateFrame} from './chinese-estate-frames.js'
import {printedSheet} from './chinese-notices.js'
import {at,clamp,scale} from './geo.js'
import {T} from './surfaces.js'
import {streetSigns} from './regional-signs.js'
import {chineseGate} from './chinese-streets.js'
import {condenser,dryingRack} from './balcony-fittings.js'

const stone=[0x9e6148,0xb18159,0x9c7458,0x625954,0x774d42,0x3e535f]
const green=[0x306159,0x32555b,0x40484c,0x475e52,0x4b6268]
const tileBook=[0xd6b08d,0xd4cab2,0xf0e4d5,0xd3c6ba]
const sides=[-1,1]

export const estateHousing=a=>a?.quarter?.region==='zh'&&
  (a.quarter.district==='gardens'||a.quarter.district==='workUnits')

// Work in whole bays. A block shares a construction system, while
// different stacks can have left- or right-handed service balconies.
export function gardenBays(a,w,cap){
  const {len,cols,levels,gap,index}=w
  const older=a.quarter.district==='workUnits'
  const tall=levels>=8&&!older
  const phase=(a.block+index*3+a.variant)%7
  const step=len/cols
  const wings=tall?estateWings(a,w,step):undefined
  const masonry=tall?wings.stock.tile:older?green[a.block%green.length]:stone[(a.block+(a.variant===3?1:0))%stone.length]
  const band=tall?wings.stock.stone:older?scale(a.c,.786):tileBook[(a.block>>>7)%4]
  const depth=Math.min(older?.706+.046*phase:tall?1.081+phase*.071:1.033,gap*.78)
  const stacks=[]
  let unit
  const put=(first,last,enclosed=false)=>{
    const left=step*first+.081,right=step*last-.081
    if(right-left>=1.51)stacks.push({first,last,left,right,mid:(left+right)*.5,span:right-left,enclosed})
  }
  if(cols>=2&&depth>.586&&levels>=2){
    if(tall&&cols>=5){
      const run=cols>7?2+phase%2:2
      const shift=cols>7&&phase%3===2?1:0
      put(shift,shift+run)
      put(cols-shift-run,cols-shift)
    }else if(older&&a.quarter.form==='walkup'&&levels>=3&&(w.front&&cols>=5||cols>=8)){
      unit=unitBays(a,w,step,phase,put)
    }else if(!older||w.front||cols>=4){
      const width=cols>4?Math.min(3,1+phase%3):cols>=3&&phase%2?2:1
      const start=phase%3===0?0:phase%3===1?cols-width:Math.floor((cols-width)/2)
      put(start,start+width)
    }
  }
  const up=tall?1.16+.319*(phase%5):0
  const order=(a.block>>>10)%3,upper=order===1?3:2
  return {stacks,depth,up,band,masonry,older,tall,phase,step,order,upper,wings,cap,unit}
}

// Shallow iron frames and rendered balcony returns on lower houses.
function frames(tile,a,w,plan,bay,start){
  const {q,u,top,dy}=w,{depth:d,older,masonry,band}=plan
  const {left,right,span,mid}=bay
  const m=tile.base,n=tile.near
  const post=older?.102:.146
  for(const s of sides){
    const x=s<0?left:right
    const forward=x-s*post*.5
    m.panel(q(forward,d+.015),u,start,post,top-start,older?a.ink:band,older?T.metal:T.slab,post*.397,(top-start)*.392)
    if(!older){
      m.wall(q(x,.075),q(x,d),start,top-start,scale(band,.731),T.plaster,d*.46,(top-start)*.4)
      n.wall(q(x-s*post,.071),q(x-s*post,d),start,top-start,scale(band,.895),T.plaster,d*.46,(top-start)*.4)
    }
  }
  const material=older?T.metal:T.slab
  const edge=older?masonry:band
  m.flat(q(mid,d*.5),u,top-.159,span,d,scale(edge,.698),material)
  m.panel(q(mid,d+.018),u,top-.185,span,.245,edge,material)
  if(!older&&top-start>dy*5){
    for(const s of sides){
      const x=s<0?left+.043:right-.043
      m.panel(q(x,d+.027),u,start,.075,top-start,masonry,T.metal)
    }
  }
}

// Window cuts retain their real position behind the projecting slab.
// Railings, clothes poles and solid infill stop below the first openable
// pane. Condensers use the service side rather than the living-room stack.
function stack(tile,a,w,plan,bay){
  const {q,u,levels,y,dy,store,front}=w
  const {older,tall,masonry,band,depth:d,phase}=plan
  const {mid:x,left,right,span}=bay
  const first=front&&store?2:1
  if(first>=levels)return
  if(bay.enclosed)return unitGallery(tile,w,plan,bay,first)
  const m=tile.base,n=tile.near
  if(tall)estateFrame(w,plan,bay,y+dy*first-.1,m,null,n)
  else frames(tile,a,w,plan,bay,y+dy*first-.1)
  if(tall||a.quarter.form==='walkup')lowerGallery(tile,a,w,plan,bay,first)
  const glass=phase%3!==0&&!older
  const rail=older?masonry:a.ink
  const colour=older?scale(a.c,.93):glass?0x466073:band
  for(let level=first;level<levels;level++){
    const base=y+level*dy,seed=(a.seed+level*481+bay.first*173)>>>0
    if(tall)balconyBase(m,w,plan,bay,level,base)
    else{
      m.flat(q(x,d*.5),u,base-.09,span,d,scale(band,.715),T.slab,span*.438,d*.418)
      m.panel(q(x,d),u,base-.097,span,.163,older?band:a.trim,T.slab,span*.38,.081)
    }
    if(older){
      m.panel(q(x,d-.031),u,base+.061,span,.217,colour,T.slab)
      m.panel(q(x,d-.031),u,base+.272,span,.469,rail,T.iron,Math.round(span/.131),1)
      for(const edge of [left,right])m.wall(q(edge,.104),q(edge,d),base+.046,.717,rail,T.iron,Math.round(d/.142),1)
    }else if(!tall)m.panel(q(x,d-.074),u,base+.066,span,.666,colour,glass?T.curtain:T.precast,span*.362,.25)
    if(!tall)m.panel(q(x,d-.014),u,base+.711,span,.076,rail,T.metal)
    if(level<=4){
      const inner=tall?d-.074:d
      n.flat(q(x,inner*.5),u,base+.059,span-.142,inner,scale(band,.855),T.slab)
      // A retrofit frame follows the opaque piers between neighbouring cuts.
      if(!older&&!tall)for(let col=bay.first+1;col<bay.last;col++){
        n.panel(q(col*plan.step,d-.093),u,base+.78,.089,dy-.889,rail,T.metal)
      }
      if(level<=3&&(seed%7<=(older?3:1))&&d+.373<w.gap)
        dryingRack(tile,w,x,base,span-.179,d+.171,seed)
    }
  }
}

// Street-facing communal entry. The tenant gets the frontage when the
// ground storey is leased. Keep the original threshold and number plate.
function unitGate(tile,a,w,scheme){
  const {q,u,y,mid,dw,len,gap}=w
  const {masonry,older,band}=scheme
  if(!w.front||w.dock||gap<.42)return
  if(w.store){
    if(gap>1.05)chineseGate(tile,a,w)
    return
  }
  // The parking door has a separate rising shutter. Only project above it
  // if the header and bracket can clear the full opening mechanism.
  const space=w.bay?Math.abs(w.bay.offset)-w.bay.w*.5:len
  const width=Math.min(dw+(older?.965:1.732),2*Math.min(mid,len-mid,space)-.061)
  const depth=Math.min(gap-.071,older?.788:1.193)
  if(width<dw+.183||depth<.284||w.dy<2.9)return
  if(rowHood(tile,a,w,width,depth)){
    entryPlate(tile,w,width,depth,older)
    return width
  }
  const n=tile.near,m=tile.base
  if(scheme.tall||a.quarter.form==='walkup'){
    entranceCap(tile,w,scheme,width,depth)
    garageHead(tile,w,scheme,width)
  }
  const dark=scale(masonry,.557)
  m.box(q(mid,depth*.5),y+2.569,width,.228,depth,masonry,T.slab,u,true)
  m.panel(q(mid,depth+.014),u,y+2.783,width,.083,band,T.slab)
  entryLight(tile,a,w,width,depth,scheme.unit?.landing)
  for(const dir of sides){
    const pos=mid+(dw*.5+.115)*dir
    n.panel(q(pos,.23),u,y+.048,.184,2.524,older?masonry:a.ink,T.wallTile,.15,1.74)
    n.panel(q(pos,.235),u,y+.076,.041,2.47,band,T.metal)
    if(!older&&depth>.77)
      n.beam(at(q(pos,.225),y+2.228),at(q(pos,.69*depth),y+2.6),.044,dark,T.metal,4)
  }
  if(!older){
    const inset=width-.12
    m.panel(q(mid,depth+.018),u,y+2.566,inset,.029,0xe7c68c,T.brass)
    for(const s of sides){
      const x=mid+s*(dw*.5+.113)
      n.wall(q(x,.082),q(x,.229),y+.038,2.519,dark,T.slab)
      n.panel(q(x,.239),u,y+.326,.068,1.889,0xceb371,T.brass)
      for(let j=0;j<4;j++)n.panel(q(x,.244),u,y+1.95+j*.092,.139,.023,a.ink,T.metal)
    }
  }
  entryPlate(tile,w,width,depth,older)
}

function entryPlate(tile,w,width,depth,older){
  const {q,u,mid,dw,y,number,flip,gap}=w,m=tile.base,n=tile.near
  if(!older&&tile.label&&gap>.56){
    const k=mid-dw*.5-.118
    n.box(q(k,.271),y+1.194,.172,.412,.071,0x323737,T.metal,u,true)
    n.panel(q(k,.309),u,y+1.432,.133,.125,0x93bab5,T.louver)
    n.panel(q(k,.311),u,y+1.327,.121,.056,0x719b7b,T.tube)
    for(const s of sides)n.panel(q(k+s*.033,.311),u,y+1.229,.037,.065,0xc6beb0,T.enamel)
  }
  const label=number?number+'号楼':null
  if(label){
    const plate=Math.min(width-.3,1.98)
    m.panel(q(mid,depth+.023),u,y+2.597,plate,.18,0x1f4c62,T.enamel)
    tile.label?.(q(mid,depth+.036),u,y+2.609,plate-.121,.153,label,0x1f4c62,flip,{ink:0xe4eadf})
  }
}

// A lean-to rain hood above a single unit. The folded lip and the small
// side gussets are wholly above the head of the working window.
function hood(tile,w,x,span,head,d,colour){
  const {q,u}=w,half=span*.5
  const a=(s,v,h)=>at(q(x+s*half,v),head+h)
  tile.base.quad(a(-1,.071,.239),a(1,.071,.239),a(1,d,.092),a(-1,d,.092),colour,T.seam,span/.22,.6)
  tile.base.panel(q(x,d),u,head+.025,span,.078,scale(colour,.747),T.metal)
  for(const s of sides){
    tile.near.tri(a(s,.07,.027),a(s,d,.06),a(s,.07,.212),scale(colour,.68),T.metal)
    const p=q(x+s*(half-.12),d)
    tile.near.beam(at(q(x+s*(half-.12),.06),head+.258),at(p,head+.103),.022,0xa0a7a1,T.metal,4)
  }
}

// Attach the shared case to the widest unoccupied panel beside the
// entrance, leaving space for the number, controls and repair notice.
function community(tile,w,scheme){
  const {q,u,holes,mid,len,y,flip}=w
  if(!w.front||!holes||w.store||w.dock||w.gap<.33)return
  const free=(l,r)=>l>=.086&&r<=len-.086&&
    holes.every(h=>r+.156<h.x-h.w*.5||l-.156>h.x+h.w*.5)
  for(const side of sides){
    const x=mid+side*2.35
    if(!free(x-.608,x+.608))continue
    w.posts?.push([x-.612,x+.612])
    const c=scheme.older?0x186457:0x1a525e
    const m=tile.base
    m.box(q(x,.153),y+.873,1.223,1.183,.133,c,T.metal,u,true)
    m.panel(q(x,.224),u,y+.938,1.123,.838,0xaeb6a7,T.enamel)
    for(let k=0;k<3;k++){
      const p=x+(k-1)*.355
      printedSheet(tile,w,p,.23,y+1.045+(k%2)*.053,.321,.623,k===1?3:k)
    }
    tile.label?.(q(x,.23),u,y+1.828,1.072,.182,'社区公告栏',c,flip,{ink:0xf4efce})
    return
  }
}

function pilasters(tile,a,w,plan){
  const {q,u,levels,len,cols,y,top,dy}=w
  const {tall,older,phase,masonry,step,band}=plan
  const m=tile.base,n=tile.near
  const bottom=y+(levels>1?dy:.131)
  if(levels>1){
    for(let j=0;j<=cols;j++){
      const edge=j===0||j===cols,feature=(j+phase)%(older?4:3)===0
      if(!edge&&!feature)continue
      const width=tall?plan.wings.pier*(edge?1:1.74):older?.104:.213
      const x=clamp(j*step,width*.5,len-width*.5)
      const pigment=tall&&edge||older&&feature?masonry:band
      m.panel(q(x,.107),u,bottom,width,top-bottom,pigment,tall?T.slab:T.plaster,width/2.6,(top-bottom)/2.61)
      if(tall)for(const s of sides){
        const v=x+s*width*.5
        m.wall(q(v,.012),q(v,.107),bottom,top-bottom,scale(pigment,.66),T.slab)
      }
    }
  }
  for(let level=1;level<levels;level++){
    if(level===1&&w.front&&w.store)continue
    const base=y+level*dy
    const course=tall?estateBelt(plan,level,levels):level===1
    if((older||tall)&&!course)continue
    const depth=course?.224:.118,drop=tall?beamDrop(plan,level,w):.123
    const rise=tall?drop+.626:course?.241:.133
    m.panel(q(len*.5,depth),u,base-drop,len,rise,course?masonry:band,T.slab,len*.351,rise*.337)
    if(course)n.flat(q(len*.5,depth*.5),u,base-drop,len,depth,scale(masonry,.644),T.slab)
  }
  m.panel(q(len*.5,.153),u,top-.337,len,.356,older?scale(a.c,.666):masonry,T.slab,len/2.8,.106)
  if(tall)m.panel(q(len*.5,.172),u,top-.106,len,.121,band,T.slab)
}

export function housingWall(tile,f,a,w){
  const {q,u,levels,cols,windows,dy,y}=w
  const plan=gardenBays(a,w,levels>=8?estateCap(f,a,w.fabric):undefined)
  const {older,phase,masonry,band,step}=plan
  const landing=plan.unit?.landing
  if(w.gap>.235)pilasters(tile,a,w,plan)
  if(landing)unitLanding(tile,w,plan)
  for(const bay of plan.stacks)stack(tile,a,w,plan,bay)
  let cover
  if(w.front||(w.store&&w.plaza)){
    cover=unitGate(tile,a,w,plan)
    community(tile,w,plan)
    if(w.open&&w.store)streetSigns(tile,a,w)
  }
  if(w.gap<.243||w.dock)return
  const free=[]
  for(let col=0;col<cols;col++)if(!plan.stacks.some(b=>b.first<=col&&b.last>col))free.push(col)
  const spare=landing&&free.filter(j=>j<landing.start||j>=landing.end)
  const service=spare?.length?spare:free
  const k=service.length?service[phase%service.length]:-1
  // Service bays read as a single channel across floors. Keep the frame
  // on solid masonry, even when a whole floor is open after a break-in.
  if(!older&&levels>=5&&k>=0&&w.gap>.617){
    const {wings}=plan
    const x=(k+.5)*step,dark=wings?wings.stock.core:scale(masonry,.689),lower=w.front&&w.store?2:1
    const low=y+lower*dy,run=w.top-low
    const width=wings?wings.pier:.133
    for(const s of sides){
      const edge=x+s*(step*.5-(wings?width*.5+.03:.136))
      const stone=!wings||plan.order===1&&s===(phase%2?1:-1)
      tile.base.panel(q(edge,.207),u,low,width,run,stone?band:dark,T.slab)
      const jamb=wings?edge-s*width*.5:edge
      tile.base.wall(q(jamb,.015),q(jamb,.208),low,run,dark,T.slab)
    }
    for(let j=lower;j<levels;j++){
      const level=y+dy*j,drop=wings&&j>lower?Math.min(.537,dy-2.618):-.029
      tile.base.panel(q(x,.134),u,level-drop,step-(wings?.067:.293),.721+drop,dark,T.precast)
      tile.base.flat(q(x,.241),u,level+.12,Math.min(step-.33,1.585),.478,a.ink,T.slab)
    }
  }
  for(const cut of windows){
    if(cut.retail)continue
    const {x,w:width,level,base}=cut
    const span=Math.min(step-.168,width+.246)
    const infill=plan.stacks.some(b=>cut.k>=b.first&&cut.k<b.last)
    const head=base+cut.h
    if(!infill&&level<4&&(!level||!landing||cut.k<landing.start||cut.k>=landing.end)){
      tile.near.panel(q(x,.158),u,base-.127,span,.139,band,T.slab)
      tile.near.panel(q(x,.163),u,head+.013,span,.089,older?a.ink:masonry,T.metal)
      tile.near.flat(q(x,.089),u,head+.014,span,.153,a.ink,T.metal)
      const sheltered=cover&&!level&&Math.abs(x-w.mid)<(span+cover)*.5+.047
      if(!sheltered&&older&&w.gap>.813&&(!w.front||!w.store)&&(level+cut.k*5+phase)%4<2&&head+.267<w.top-.112){
        const dye=[0x467782,0x6e958c,0x99483c,0x2d6278][(cut.k+phase)%4]
        hood(tile,w,x,span,head,.552+.053*(phase%4),dye)
      }
    }
    if(!level||cut.k!==k||w.gap<.617)continue
    const salt=(a.seed+level*53)>>>0
    if(w.store&&w.front&&level===1)continue
    if(levels<6&&salt%4===0)continue
    condenser(tile,w,x+(salt%3-1)*.173,y+level*dy+.179,salt)
  }
}
