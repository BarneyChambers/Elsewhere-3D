import {mural} from './frontage.js'
import {basis,scale} from './geo.js'
import {T} from './mesh.js'
import {surfaces} from './furnishings.js'

const paper=0xdbc9a6,steel=0x454947,sienna=0x975739
const spines=[0x72806e,0xaf884b,0x783632,0x67747b,0x354f52,0x744e34,0x695840]

// Make each bay read as a single category at the door, with short runs
// of matching packets, gaps and a few remaining singles at closer range.
function stock(scene,row,library,bulk){
  if(library||scene==='books'||scene==='school')return 'books'
  if(bulk||['hardware','electronics','auto','clocks','lateShow'].includes(scene))return row%2?'hardware':'parcel'
  if(['office','civic','bank','transit','painter','birdwatch'].includes(scene))return row===0?'parcel':'records'
  if(scene==='medical'||scene==='medic')return row%2?'cartons':'pharmacy'
  if(['clothes','salon','hotel','sewingRoom','departure'].includes(scene))return row%2?'linen':'cartons'
  if(['florist','garden','farm','seedlings'].includes(scene))return row%2?'pottery':'parcel'
  if(['coffee','pub','bakery','grocery','restaurant','butcher','bottling','pieDay'].includes(scene))return row%2?'cartons':'preserves'
  if(row===0)return 'parcel'
  if(row===2||scene==='letters')return 'books'
  return row===1?'preserves':'cartons'
}

export function shelves(m,f,y,style,r,timber,visited=0){
  const {u,p,w,h,d,type}=f,pt=basis(p,u)
  const library=type==='bookcase',bulk=type==='industrial',rack=type==='rack'
  let show=true
  const box=(x,z,b,width,height,depth,c,t)=>show&&m.box(pt(x,z),y+b,width,height,depth,c,t,u)
  const tag=(x,z,b,width,height,c)=>show&&m.panel(pt(x,z),u,y+b,width,height,c)
  const levels=surfaces[type]||[.14,.564,.988,1.412]
  if(!f.model){
    const c=rack?steel:timber,t=rack?T.metal:T.wood
    if(!rack)box(0,-d*.46,.08,w,h-.09,.031,scale(c,.54),T.wood)
    for(const s of [-1,1])box(s*(w*.5-.027),0,0,.054,h,d,c,t)
    // Reserve the narrow gap below the cornice for a fascia.
    for(const top of levels)m.box(p,y+top-.044,w,.044,d,c,t,u,true)
    m.box(p,y+h-.072,w,.072,d,c,t,u,true)
    if(rack){
      tag(0,d*.5+.002,h-.06,w-.114,.041,style.ink)
      for(const x of [-.643,.227,.582])tag(x,d*.5+.004,h-.056,.123,.033,paper)
    }
  }
  if(f.counter){
    // A red enamel exchange plate, brass scales and a coin return drawer.
    const z=d*.5+.016,h=1.253,gold=0xf1bb55,bg=0x962f23
    box(0,z,h-.162,.623,.562,.055,0x2a3336,T.metal)
    tag(0,z+.032,h-.04,.574,.414,gold)
    tag(0,z+.034,h-.026,.547,.386,bg)
    tag(0,z+.036,h,.265,.023,gold)
    tag(0,z+.038,h,.026,.318,paper)
    tag(0,z+.04,h+.243,.378,.022,gold)
    for(const side of [-1,1]){
      tag(side*.163,z+.042,h+.103,.012,.143,paper)
      for(let i=0;i<4;i++)tag(side*.163,z+.042,h+.042+i*.017,.059+i*.032,.018,gold)
      tag(side*.236,z+.038,h+.292,.018,.018,paper)
    }
    box(0,z+.042,h-.143,.534,.082,.092,steel,T.metal)
    tag(-.127,z+.091,h-.124,.18,.028,0x101414)
    tag(.137,z+.091,h-.12,.092,.032,gold)
  }
  for(const [row,base] of levels.entries()){
    const kind=stock(style.scene,row,library,bulk)
    const tint=r.pick([style.ink,style.spot,sienna,0x6a7860])
    const count=kind==='books'?Math.floor((w-.17)/.084):
      kind==='parcel'||kind==='linen'||kind==='hardware'?Math.floor((w-.16)/.435):Math.floor((w-.17)/.183)
    const width=(w-.17)/count
    const gap=r.int(-1,count-1),voids=style.sparse?Math.ceil(count*.48):r.int(0,1)
    for(let i=0;i<count;i++){
      if(i>=gap&&i<gap+voids||r()<.073)continue
      // Keep consuming the same random draws. Searching this bay cannot
      // move stock elsewhere or recolour a neighbouring fitting.
      show=!visited||visited===1&&(i+row)%3!==0
      const x=width*(i-(count-1)/2),c=i<count*.55?tint:scale(tint,.68)
      const z=r(-.021,.028)
      if(kind==='books'||kind==='records'){
        const files=kind==='records',height=files?.302:r(.21,.304)
        box(x,z,base,width-.005,height,.222,files?c:r.pick(spines),T.cloth)
        tag(x,z+.113,base+height*.62,width*.76,files?.074:.014,paper)
        if(files)tag(x,z+.115,base+.054,.024,.024,steel)
      }else if(kind==='parcel'||kind==='hardware'){
        const crate=kind==='hardware',height=crate?.208:r(.189,.317),depth=d*.715
        box(x,z,base,width-.04,height,depth,crate?c:r.pick([0xa8855f,0x8f724e,0xb59570]),crate?T.metal:T.cloth)
        const front=z+depth/2+.002
        tag(x,front,base+height*.6,crate?width*.54:.085,crate?.053:height*.4,crate?steel:0x7d5d3b)
        if(!crate&&show)m.flat(pt(x,z),u,y+base+height+.002,.085,depth,0x916a43)
        tag(x-width*.225,front,base+.032,.135,.063,paper)
      }else if(kind==='linen'){
        const folds=r.int(2,3)
        for(let j=0;j<folds;j++)box(x+z*j*.5,z,base+j*.084,width-.095,.082,.321,
          j===1?paper:c,j===1?T.knit:T.plaid)
      }else if(kind==='cartons'){
        const height=r()<.8?.247:.156
        box(x,z,base,width-.012,height,.19,paper,T.cloth)
        tag(x,z+.098,base+.029,width-.012,.057,c)
        tag(x,z+.098,base+height-.05,width*.6,.016,steel)
      }else{
        const jar=kind==='preserves',pot=kind==='pottery',height=pot?.172:jar?.134:.184
        if(!show)continue
        const center=pt(x,z)
        m.pole(center,y+base,height,.065,pot?sienna:jar?c:0x704329,T.slab,7,pot?.087:.065)
        m.pole(center,y+base+height,pot?.024:.032,pot?.092:jar?.068:.044,pot?0x995331:jar?0x827155:paper,T.metal,7)
        if(!pot)tag(x,z+.066,base+.037,.085,.058,jar?paper:0xa9cebb)
      }
    }
  }
}

// The street counter is also a landmark from inside a shop. Stay inside
// the planned case, including the handles and the slightly open drawer.
export function displayCase(m,f,y,style,visited){
  const {p,u,w,d}=f,pt=basis(p,u),front=d*.5,edge=w*.5
  const {ink,spot,scene,trim}=style,brass=0xb99861,oak=0x6a4733
  const enamel=scale(ink,1.087),shadow=scale(ink,.41),ash=0xe1d5b9
  const box=(x,z,b,width,h,depth,c,t=T.wood)=>m.box(pt(x,z),y+b,width,h,depth,c,t,u,true)
  const tag=(x,z,b,width,h,c,t)=>m.panel(pt(x,z),u,y+b,width,h,c,t)
  const disc=(x,z,b,h,r,r2,c,t=T.porcelain)=>m.pole(pt(x,z),y+b,h,r,c,t,8,r2)
  box(0,0,0,w-.124,.077,d-.099,shadow)
  box(0,-.017,.074,w-.035,.461,d-.084,enamel,T.solid)
  box(0,0,.071,w,.039,d-.03,trim)
  for(const s of [-1,0,1]){
    const x=s*(w-.097)/3,z=front-(s===1&&visited?.044:.063)
    tag(x,front-.058,.145,.568,.344,shadow)
    box(x,z-.017,.16,.542,.313,.064,scale(ink,1.326),T.solid)
    tag(x,z+.018,.18,.501,.265,enamel,T.solid)
    tag(x,z+.02,.18,.501,.008,scale(ink,1.46))
    tag(x,z+.021,.336,.147,.076,brass,T.brass)
    tag(x,z+.023,.348,.126,.052,0xcab38c)
    box(x,z+.026,.278,.128,.027,.032,brass,T.brass)
  }
  box(0,-front+.055,.523,w-.116,.724,.034,scale(oak,.51))
  for(const s of [-1,1]){
    const x=s*(edge-.058)
    box(x,.011,.503,.069,.74,d-.057,oak)
    box(x,front-.049,.521,.033,.737,.025,brass,T.brass)
    box(x,front-.061,.11,.063,.401,.047,trim)
  }
  const sheets=[.601,.926]
  for(const top of sheets){
    box(0,0,top-.066,w,.063,d-.029,oak)
    box(0,0,top-.018,w-.036,.018,d-.045,ash,T.porcelain)
    box(0,front-.018,top-.045,w-.046,.016,.021,brass,T.brass)
    for(const sign of [-1,1]){
      tag(sign*.47,front-.006,top-.056,.154,.047,0xd7c6a2)
      tag(sign*.47,front-.003,top-.039,.073,.009,steel)
    }
  }
  box(0,0,1.216,w,.052,d,trim)
  box(0,0,1.267,w-.012,.021,d-.009,0x806048)
  tag(0,front+.001,1.232,w-.091,.009,brass,T.brass)
  // A recessed bulb behind each price rail gives the goods a soft edge
  // while leaving the vendor and the room on their usual lighting.
  for(const b of [.86,1.215]){
    box(0,front-.074,b-.021,w*.728,.021,.043,steel,T.metal)
    box(0,front-.082,b-.029,w*.706,.012,.023,0xffda9b,T.light)
  }

  // The ticket strip and trays stay behind when a container is empty.
  const food=['coffee','restaurant','bakery','butcher','grocery'].includes(scene)
  if(food){
    for(const [row,b] of sheets.entries())for(const side of [-1,1]){
      const x=side*.431
      box(x,.045,b,.777,.036,.477,0x9e9c89,T.metal)
      box(x,.051,b+.034,.733,.005,.426,paper,T.cloth)
      if(visited===2||visited&&side===1&&row===1)continue
      if(scene==='butcher'){
        box(x,.088,b+.041,.448,.117,.323,0xc3b196,T.cloth)
        box(x,.089,b+.046,.018,.116,.325,oak,T.cloth)
      }else for(let j=-1;j<2;j++){
        const px=x+j*.232
        if(visited&&j===0||side===1&&!row&&j===1)continue
        disc(px,.108,b+.038,.061,.078,.106,0xba763b,T.cloth)
        disc(px,.108,b+.099,.037,.106,.067,row?0xd6ad6a:0x9c542d,T.cloth)
        if(row)disc(px,.108,b+.136,.013,.066,.051,side>0?0x733622:ash)
      }
    }
    return
  }
  if(visited===2)return
  function folio(x,z,b,n,tone){
    for(let i=0;i<n;i++){
      const a=b+.054*i,t=x+(i%2)*.024,l=z-.016*i
      box(t,l,a,.369,.052,.324,i===1?trim:tone,T.cloth)
      tag(t,l+.163,a+.009,.348,.032,ash)
      tag(t-.109,l+.166,a+.004,.023,.045,oak)
    }
  }
  if(scene==='gift'||scene==='books'){
    // Wrapped folios, a pair of mounted prints and glazed stoneware.
    folio(-.598,.102,sheets[0],visited?1:3,0x715440)
    if(!visited)folio(-.157,.063,sheets[0],2,0x4a6157)
    const photo=style.photo&&f.counter
    if(photo){
      const x=-.578,h=sheets[1],black=0x252a2a,silver=0xb1b4a8
      // Chrome rangefinder, leather wrap, rewind and a stepped lens.
      // The camera is a real item on the front counter at Starling Photo.
      if(!visited||visited===3){
        box(x,.081,h,.39,.187,.148,black,T.cloth)
        box(x,.081,h+.164,.403,.048,.151,silver,T.metal)
        box(x,.081,h,.399,.017,.15,silver,T.metal)
        tag(x-.128,.161,h+.169,.056,.033,black)
        tag(x-.127,.163,h+.178,.039,.017,0x69878a)
        disc(x+.107,.081,h+.212,.02,.038,.038,silver,T.metal)
        disc(x-.137,.081,h+.212,.014,.042,.04,black,T.metal)
        for(const [z,t,r,c] of [[.153,.027,.094,silver],[.18,.06,.081,black],[.24,.018,.081,silver],
          [.258,.01,.07,black],[.268,.006,.053,0x39545c]]){
          const [a,k]=pt(x+.018,z),[v,q]=pt(x+.018,z+t)
          m.beam([a,y+h+.095,k],[v,y+h+.095,q],r,c,T.metal,14,r,true)
        }
        tag(x+.037,.277,h+.107,.023,.012,0xabb8b1)
      }
      // Film boxes take the same oxide and ochre as the shop signs.
      for(let j=0;j<(visited?1:3);j++){
        const X=.516+(j%2)*.138,H=sheets[0]+(j===2?.112:0)
        box(X,.109,H,.13,.112,.148,j===1?sienna:0xd7a555,T.cloth)
        tag(X,.185,H+.053,.13,.033,0xa9382a)
        tag(X+.032,.187,H+.012,.043,.024,paper)
      }
      for(let j=0;j<(visited?1:2);j++){
        const X=.216+j*.112,Z=j?.177:.128
        disc(X,Z,sheets[0],.147,.052,.052,steel,T.metal)
        disc(X,Z,sheets[0]+.137,.018,.056,.056,ash,T.metal)
        tag(X,Z+.054,sheets[0]+.029,.059,.092,paper)
      }
    }else for(const [x,z,row,h,c] of [[.594,.052,0,.201,0xa66542],[.328,.142,0,.148,ash],
      [-.611,.052,1,.195,0x6c897d],[-.382,.148,1,.114,0xb97947]]){
      if(visited&&h<.15)continue
      const b=sheets[row],r=h*.526
      disc(x,z,b,h*.53,r*.62,r,c)
      disc(x,z,b+h*.53,h*.29,r,r*.402,c)
      disc(x,z,b+h*.82,h*.18,r*.402,r*.43,c)
      disc(x,z,b+h,h*.049,r*.47,r*.47,brass,T.brass)
      disc(x,z,b+h*1.049,.001,r*.319,r*.319,shadow,T.solid)
    }
    for(let j=0;j<2;j++){
      if(visited&&j===0)continue
      const x=.041+j*.513,b=sheets[1],z=j?.102:.033
      box(x,z,b,.469,.254,.061,oak)
      tag(x,z+.033,b+.015,.439,.225,ash)
      mural(m,pt(x,z+.036),u,y+b+.037,.37,(style.print+j*3)%8)
    }
    return
  }
  // Enamel radios and a lens with two concentric rings. A workshop
  // leaves a manual next to the case even when the stock is sparse.
  folio(-.51,.055,sheets[0],2,0x67534a)
  for(const [x,b] of [[.352,sheets[0]],[-.414,sheets[1]],[.328,sheets[1]]]){
    if(visited&&x<0)continue
    const lens=x<0
    box(x,.059,b,.469,.205,.214,lens?steel:enamel,T.metal)
    tag(x,.168,b+.065,.39,.107,0x2e3030)
    if(lens){
      for(const [z,r,c] of [[.171,.086,ash],[.218,.062,0x21252a]]){
        const [a,k]=pt(x,z),[v,q]=pt(x,z+.05)
        m.beam([a,y+b+.1,k],[v,y+b+.1,q],r,c,T.metal,10,r,true)
      }
    }else{
      for(let j=0;j<4;j++)tag(x-.067,.17,b+.077+.026*j,.224,.008,ash)
      box(x+.138,.188,b+.088,.064,.064,.048,brass,T.brass)
    }
    box(x-.131,.029,b+.205,.081,.033,.063,spot,T.metal)
  }
}
