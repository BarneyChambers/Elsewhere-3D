import {T} from './mesh.js'
import {at,clamp,scale,inShape} from './geo.js'
import {chineseWall,chineseWindow} from './chinese-streets.js'
import {medinaWall,medinaWindow} from './medina.js'
import {streetSigns} from './regional-signs.js'

const iron=0x343739
const joinery={
  panel:'plain',stone:'terrace',lantern:'plain',gallery:'plain',glass:'plain',
  tile:'villa',court:'plain',veranda:'porch',timber:'timber',brick:'terrace'
}
export function localStyle(a,style,join,decor){
  if(!a)return
  const {c,trim,ink,tex,family,pattern}=a
  Object.assign(style,{c,trim,tex})
  if(a.medina){
    style.medina=true
    style.roof=a.roof
    style.trim=ink
    style.tex=pattern.tier===3||a.city.mountain?T.ashlar:T.limewash
  }
  if(a.chinese){
    // The visible finish is local to the district. Exposed hardwood and
    // lime infill can cover the same mapped structural material.
    style.chinese=a.chinese
    style.roof=a.roof
    style.tex=a.chinese==='lane'||a.infill?T.limewash:a.chinese==='wharf'?T.wood:a.office&&a.variant===1?T.curtain:T.precast
  }
  if(join)Object.assign(join,{kind:joinery[family],trim,stain:ink,stripe:c})
  const shutters=['gallery','veranda','tile'].includes(family)||family==='timber'&&pattern.windows%2===0
  Object.assign(decor,{paint:a.medina?ink:trim,stain:ink,shutters:shutters&&pattern.windows!==5})
}
export function localPane(a,glass,level){
  if(!a)return glass
  if(a.medina&&level)return 0x604f00|(glass&255)
  if(a.chinese&&level)return (a.chinese==='avenue'?0x507a00:0x716300)|(glass&255)
  if(a.family==='glass'&&level)return 0x204900|(glass&255)
  if(a.family==='panel'&&level)return 0xf1c500|(glass&255)
  return glass
}

// Put projecting work on the street and on open rear yards, including
// markets inside a block. A blind party wall receives no false balcony.
function openFace(tile,f,w){
  const {len,q}=w
  if(len<3.15)return false
  for(const t of [.16,.5,.84]){
    const probe=q(t*len,.83)
    if(tile.blocks?.some(b=>b.id!==f.id&&b.tags.building&&inShape(probe,b)))return false
  }
  return true
}

function pediment(m,q,u,x,z,y,w,h,c,ink){
  const l=q(x-w*.5,z),r=q(x+w*.5,z),p=q(x,z)
  m.tri(at(l,y),at(p,y+h),at(r,y),c,T.slab)
  m.tri(at(q(x-w*.37,z+.02),y+h*.14),at(q(x,z+.02),y+h*.80),at(q(x+w*.37,z+.02),y+h*.14),ink,T.slab)
  m.panel(q(x,z+.03),u,y-.06,w+.12,.108,c,T.slab)
}
// Use a pair of quads per course instead of hundreds of closed, buried
// boxes. The underside catches light and reads from below at street level.
function course(m,w,height,rise,depth,c,mat=T.slab,x=w.len*.5,span=w.len){
  const {q,u}=w
  const l=x-span*.5,r=x+span*.5
  m.panel(q(x,depth),u,height,span,rise,c,mat,span/2.55,rise/2.55)
  m.quad(at(q(l,0),height),at(q(r,0),height),at(q(r,depth),height),at(q(l,depth),height),scale(c,.72),mat,span*.42,depth*.42)
}
function crest(tile,a,w){
  const {q,u,top:y,len,front,cols}=w,m=tile.base,n=tile.near
  const {family:g,trim,c,ink,pattern:{crown:k}}=a
  const x=len*.5
  const key=k%4,prestige=front||w.plaza
  const span=Math.min(len-.24,[2.56,3.37,5.41,6.54][key])
  if(g==='panel'){
    const h=[.38,.65,.24,.34][key]
    course(m,w,y-.34,.21,.225,ink)
    m.box(q(x,.018),y-.07,len,h,.243,trim,T.precast,u)
    if(k>3)m.panel(q(x,.162),u,y+.061,len,.104,ink,T.metal)
    if(prestige&&k%2){
      const width=Math.min(len*.75,len/cols*1.036)
      m.box(q(x,-.22),y,width,.49,.769,c,T.precast,u)
      m.box(q(x,-.211),y+.49,width+.17,.119,.914,ink,T.metal,u)
    }
  }else if(g==='glass'){
    const deep=[.28,.13,.41,.235][key]
    course(m,w,y-.384,.348,deep,ink,T.metal)
    m.panel(q(x,deep+.015),u,y-.237,len,.075,trim,T.brass)
    if(k>=4)m.panel(q(x,deep+.017),u,y-.119,len,.038,trim,T.brass)
    if(prestige&&k%2===0)for(const s of [-1,1]){
      const xx=x+(.5*len-.28)*s
      m.box(q(xx,.092),y-.47,.31,1+key*.37,.371,ink,T.metal,u)
      m.panel(q(xx,.286),u,y-.396,.065,.87+key*.37,trim,T.brass)
    }
  }else if(g==='stone'||g==='brick'){
    const depth=g==='stone'?.364:.246
    course(m,w,y-.443,.089,depth-.052,trim)
    m.box(q(x,.13),y-.237,len+.144,.155,depth*1.57,trim,T.ashlar,u,true)
    if(k!==3)n.panel(q(x,depth-.036),u,y-.366,len,.124,scale(trim,.87),T.quoin,1,1)
    if(prestige){
      if(k===0||k===5)pediment(m,q,u,x,.291,y-.016,span,.73+(k===5?.49:0),trim,c)
      else if(k===1||k===4){
        const count=k===1?1:2
        for(let i=0;i<count;i++){
          const cx=len*(i+.5)/count
          m.box(q(cx,.027),y-.07,span/count,.64,.27,c,T.ashlar,u)
          m.box(q(cx,.05),y+.566,span/count+.17,.116,.356,trim,T.slab,u)
          n.panel(q(cx,.183),u,y+.126,.387,.297,trim,T.louver)
        }
      }else if(k===2||k===7){
        const count=clamp(Math.round(len/(k===2?2.81:4.41)),2,10)
        for(let i=0;i<=count;i++)m.box(q(.16+(len-.32)*i/count,.058),y-.029,.316,.428,.292,trim,T.ashlar,u)
        m.panel(q(x,.077),u,y,len,.293,iron,T.fret,len/.27,1)
      }else if(k===6)n.panel(q(x,.298),u,y-.312,len,.158,ink,T.metal)
    }
  }else if(g==='gallery'||g==='court'||g==='tile'){
    const h=[.355,.511,.703,.178][key]
    const col=g==='tile'?trim:c
    if(!w.pitched)course(m,w,y-.115,h+.115,.126,col,T.plaster)
    const top=w.pitched?y:y+h
    m.box(q(x,.067),top-.121,len+.152,.16,.367,trim,T.slab,u)
    const motif=g==='court'?T.screen:g==='tile'?T.azulejo:T.lace
    if(key!==3)n.panel(q(x,.214),u,y-.389,len,.177,g==='tile'?0x1b4e88:ink,motif,len/.285,1)
    if(!prestige)return
    if(g==='tile'||g==='court'){
      if(k%3===1||k===6){
        const steps=clamp(Math.round(len/(k===6?1.4:.776)),3,21)
        for(let j=0;j<steps;j++)m.box(q(len*(j+.5)/steps,.036),top,.296,.24,.227,trim,T.slab,u)
      }else if(k%3===2){
        pediment(m,q,u,x,.174,top,span,.746,trim,c)
      }else for(const side of [-1,1]){
        const p=q(x+(x-.235)*side,.009)
        m.pole(p,top-.31,.771,.224,trim,T.ashlar,6)
        m.pole(p,top+.46,.553,.261,ink,T.metal,6,.018)
      }
    }else if(k%2===1){
      m.box(q(x,.022),top,span,.403,.252,c,T.plaster,u)
      m.box(q(x,.059),top+.381,span+.141,.133,.389,trim,T.slab,u)
      n.panel(q(x,.157),u,top+.077,span-.251,.211,ink,T.screen,span/.341,1)
    }else if(k>2)pediment(m,q,u,x,.274,top,span,.693,trim,c)
  }else if(g==='timber'||g==='veranda'){
    const deep=[.394,.428,.565,.642][key]
    course(m,w,y-.192,.148,deep,ink,T.wood)
    m.panel(q(x,deep+.014),u,y-.164,len,.071,trim,T.wood)
    if(k%3!==2)n.panel(q(x,deep-.071),u,y-.357,len,.168,trim,T.lace,len/(.381+.079*key),1)
    if(k%2&&prestige){
      const count=Math.min(16,cols+key)
      for(let j=0;j<count;j++)n.box(q(len*(j+.5)/count,deep*.52),y-.279,.1,.117,deep+.125,ink,T.wood,u)
    }
    if(prestige&&k>=4)pediment(m,q,u,x,deep+.012,y-.097,span,.997,trim,ink)
  }else{
    course(m,w,y-.32,.164,.165,k%3?trim:ink,T.metal)
    if(!w.pitched)m.panel(q(x,.079),u,y,len,.255+key*.157,c,T.precast,len/2,.25)
    if(k>=4)m.panel(q(x,.208),u,y-.099,len,.043,ink,T.metal)
  }
}

function piers(tile,a,w){
  const {q,u,y,top,len,cols,mid,dw,dy,front,store,levels}=w
  const {family:g,c,trim,ink,pattern:{columns:k}}=a
  const m=tile.base,n=tile.near,dx=len/cols
  const stone=g==='stone',wood=g==='timber'||g==='veranda',tower=g==='glass',panel=g==='panel'
  const material=wood?T.wood:stone?T.ashlar:panel?T.precast:tower||g==='lantern'?T.metal:T.plaster
  const paint=wood||panel?ink:tower&&k%2?scale(c,.53):trim
  const width=Math.min(dx*.152,[.238,.166,.298,.179,.228,.136][k])
  const depth=[.104,.156,.146,.21,.119,.174][k]
  const h=top-y
  for(let i=0;i<=cols;i++){
    const edge=i===0||i===cols
    if(!edge){
      if(!w.open)continue
      const centre=Math.abs(i-cols*.5)<=.5
      const show=[false,i%2===1,centre,i%3===0,true,i===1||i===cols-1][k]
      if(!show||levels<2&&!stone&&!wood)continue
    }else if(k===1&&!stone||!w.open&&k!==4)continue
    const x=edge?i===0?width*.56:len-width*.56:i*dx
    const raised=front&&(Math.abs(mid-x)<dw*.5+width+.23||store&&!edge||w.bay&&Math.abs(mid+w.bay.offset-x)<w.bay.w*.5+width+.23)
    const bottom=y+(raised?dy+.082:.277)
    if(bottom+.516>top)continue
    const d=tower?depth+.126:depth
    const thick=(stone||tower)&&w.open
    if(thick)m.box(q(x,d*.496),bottom,width,top-.202-bottom,d,paint,material,u)
    else m.panel(q(x,d),u,bottom,width,top-.221-bottom,paint,material,width/2,h/2.55)
    if(stone&&top-bottom>1.01){
      n.box(q(x,d*.67),top-.616,width+.174,.177,d+.178,trim,T.slab,u)
      n.box(q(x,d*.59),bottom-.032,width+.109,.316,d+.109,scale(trim,.861),T.ashlar,u)
      n.panel(q(x,d+.013),u,bottom+.383,width*.42,top-.951-bottom,scale(c,.92),T.ashlar,.121,h/2)
    }else if(tower){
      m.panel(q(x,d+.015),u,bottom,width*(k===2?.5:.29),top-.204-bottom,trim,T.brass)
    }else if(g==='gallery'||g==='tile'||g==='court'){
      n.panel(q(x,d+.009),u,bottom,width*.59,top-.27-bottom,g==='tile'?0x205480:scale(c,.864),
        g==='tile'?T.azulejo:T.plaster,1,h/(g==='tile'?.18:2.46))
    }else if(k===5&&w.open)n.panel(q(x+width*.8,d),u,bottom,.063,top-.29-bottom,paint,material)
  }
}

function balconyParts(k,cols,level){
  // Spanning galleries, staggered pairs, narrow centre bays, and returns.
  switch(k){
    case 0:return [[0,cols]]
    case 1:return [[0,Math.ceil(cols*.52)]]
    case 2:return [[Math.floor(cols*.5),cols]]
    case 3:return [[Math.floor((cols-1)*.5),Math.ceil((cols+1)*.5)]]
    case 4:return cols>=3?[[0,1],[cols-1,cols]]:[[0,1]]
    case 5:return level%2?[[0,Math.ceil(cols*.5)]]:[[Math.floor(cols*.5),cols]]
    case 6:return level%2?[[0,cols]]:[]
    default:return []
  }
}
function gallery(tile,a,w,level){
  const {family:g,trim,ink,pattern:{balcony:k,windows}}=a
  const {q,u,len,cols,y,dy}=w
  const grand=g==='gallery'||g==='veranda',slab=g==='panel'
  const bar=g==='brick'||g==='stone'||g==='tile'
  const screen=g==='court'
  const glass=g==='glass'
  if(glass&&(a.office||level>5)||a.office&&level>4&&!grand)return
  if(bar&&level>1+k%2||g==='lantern'&&level%2===0||g==='brick'&&k<2)return
  const dx=len/cols,sets=balconyParts(k,cols,level)
  const m=tile.base,n=tile.near,shelves=grand||g==='timber'
  const bottom=y+dy*level+.135
  for(const [l,r] of sets){
    const x=(l+r)*dx*.5
    const wide=(r-l)*dx-(bar?.684:grand?.299:.427)
    if(wide<1.194)continue
    const depth=(bar?.48:grand?.921:g==='timber'?.881:.714)+.049*(k%3)
    const height=slab?.801:shelves?.91:.939
    const wood=shelves&&g!=='gallery'
    const rail=wood?ink:bar?iron:trim
    const type=bar||g==='gallery'?T.fret:screen?T.screen:slab?T.precast:wood?T.lace:T.iron
    const deck=wood?T.wood:T.slab
    const count=type===T.precast?wide/2.55:Math.max(3,Math.round(wide/(wood?.49:bar?.219:.313)))
    const tint=grand?ink:slab?windows%2?trim:ink:rail
    m.box(q(x,depth*.5),bottom-.124,wide,.124,depth,trim,deck,u,true)
    m.panel(q(x,depth-.038),u,bottom,wide,height,tint,type,count,1)
    m.panel(q(x,depth+.012),u,bottom+height-.065,wide+.016,.073,tint,wood?T.wood:T.metal)
    for(const side of [-1,1]){
      const at=x+side*wide*.5
      n.wall(q(at,.031),q(at,depth-.038),bottom,height,tint,type,type===T.precast?.43:3,1)
      n.box(q(at,depth-.043),bottom,.061,height,.068,rail,T.metal,u)
    }
    if(level>4)continue
    if(grand)for(let i=l;i<=r&&i-l<11;i++){
      const a=i===l?x-wide*.5+.058:i===r?x+wide*.5-.058:dx*i
      const tall=dy-.269
      const cap=windows%3===0
      m.panel(q(a,depth-.081),u,bottom+.05,.099,tall,ink,T.wood,.05,1.28)
      if(cap)n.panel(q(a,depth-.067),u,bottom+tall-.243,.263,.216,trim,T.louver)
    }
    if(wood||grand){
      const cap=dy-.267
      m.panel(q(x,depth-.054),u,bottom+cap,wide,.177,ink,T.wood,wide/2.55,.119)
      if(k%2===0)n.panel(q(x,depth-.056),u,bottom+cap-.155,wide,.16,trim,T.lace,Math.round(wide/.336),1)
    }
    if(bar)for(const s of [-.37,.37]){
      const xx=x+s*wide
      n.beam(at(q(xx,.067),bottom-.41),at(q(xx,depth-.072),bottom-.093),.047,rail,T.metal,4)
    }
  }
}

function levels(tile,a,w){
  const {family:g,trim,c,ink,pattern}=a
  const {y,dy,len,q,u,levels,cols}=w
  const m=tile.base,n=tile.near,tower=g==='glass'
  for(let l=1;l<levels;l++){
    const h=y+dy*l
    if(tower){
      const belt=(l+pattern.tier)%(3+pattern.windows%4)===0
      course(m,w,h-.164,belt?.48:.119,belt?.33:.137,ink,T.metal)
      if(belt)m.panel(q(len*.5,.344),u,h+.158,len,.055,trim,T.brass)
    }else if(g==='panel'){
      m.panel(q(len*.5,.099),u,h-.112,len,.152,scale(c,.704),T.precast,len/2.48,.13)
    }else if(g==='stone'||g==='brick'){
      if(l===1||l===levels-1||l%3===0)course(m,w,h-.043,.211,g==='stone'?.213:.144,trim,T.ashlar)
    }else if(g==='tile'||g==='court'){
      const glazed=g==='tile'
      if(l<=3)n.panel(q(len*.5,.111),u,h+.079,len,.198,glazed?0x18467c:ink,glazed?T.azulejo:T.screen,len/.198,1)
    }else if(g==='gallery'){
      course(m,w,h-.198,.11,.157,scale(c,.739),T.plaster)
      m.panel(q(len*.5,.161),u,h-.083,len,.087,trim,T.plaster)
    }else if(g==='lantern'&&l%3===1){
      m.panel(q(len*.5,.121),u,h-.119,len,.241,ink,T.metal)
    }
    if(w.open&&cols>=1&&(w.front||w.plaza||pattern.tier===2)&&l<=(g==='panel'?9:5))gallery(tile,a,w,l)
  }
}

function portal(tile,a,w){
  const {q,u,mid:x,y,dw,store,dy,len}=w,m=tile.base,n=tile.near
  const {family:g,pattern:{entrance:k},ink,trim,c}=a
  const clear=Math.min(x,len-x)-dw*.5
  if(clear<.193)return
  const span=dw+Math.min(.713,clear*1.91)
  const stone=g==='stone'||g==='brick',dark=g==='glass'||g==='lantern'
  const mat=stone?T.ashlar:dark?T.metal:g==='timber'||g==='veranda'?T.woodwork:T.slab
  const dye=stone?trim:ink
  for(const side of [-1,1]){
    const a=x+side*(dw*.5+.124)
    const size=Math.min(clear-.041,k===1?.194:.148)
    if(k!==3)m.panel(q(a,.226),u,y+.083,size,2.352,dye,mat,.081,1)
    if(k===0||k===2){
      n.box(q(a,.154),y,.211,k===2?.44:.29,.291,dark?trim:dye,mat,u)
      n.box(q(a,.151),y+2.261,.221,.139,.327,trim,mat,u)
    }
    if(k===3)n.panel(q(a,.221),u,y+.146,size,2.203,trim,g==='tile'?T.azulejo:T.quoin,1,7)
  }
  if(store)return
  const h=y+2.492
  if(stone&&k%2===0)pediment(m,q,u,x,.353,h,span,k===0?.397:.578,trim,c)
  else if(['court','tile','gallery'].includes(g)&&k!==1){
    const ht=Math.min(dy-2.52,.506+k*.085)
    if(ht>.179)m.panel(q(x,.313),u,h,span,ht,trim,T.arch)
    if(g==='tile')n.panel(q(x,.245),u,h-.095,span,.133,0x163977,T.azulejo,span/.133,1)
  }else{
    const deep=.523+k*.112
    m.box(q(x,deep*.5),h,span,.116,deep,dye,mat,u,true)
    n.panel(q(x,deep+.019),u,h+.027,span,.045,trim,dark?T.brass:T.wood)
    if(k===3||g==='timber'){
      for(const s of [-1,1]){
        const xx=x+s*(dw*.5+.079)
        n.beam(at(q(xx,.108),h-.412),at(q(xx,deep-.11),h),.04,ink,mat,5)
      }
    }
  }
}

export function regionalWindow(tile,a,w,k,x,width,height,y,level){
  if(a.medina)return medinaWindow(tile,a,w,k,x,width,height,y,level)
  if(a.chinese)return chineseWindow(tile,a,w,k,x,width,height,y,level)
  const {q,u,dy,len,cols,front,store}=w
  if(!w.open||!level&&front&&store||level>5)return
  const {pattern,family:g,trim,ink,c}=a
  const n=tile.near,m=tile.base,f=pattern.windows
  const dx=len/cols,top=y+height,span=Math.min(dx-.182,width+.439)
  const ht=Math.min(.558,dy-.869-height)
  if(ht<.156||width<.79)return
  const feature=front||w.plaza
  const wood=g==='timber'||g==='veranda'
  if(g==='tile'||g==='stone'||g==='court'||g==='gallery'||g==='brick'){
    const stone=g==='stone',arch=g==='tile'||g==='gallery'||f===2||f===0||stone&&f===5
    if(arch&&(level<2||f%2===1)){
      m.panel(q(x,.182),u,top+.028,span,ht*(f%3===0?.78:.967),g==='brick'?c:trim,T.arch)
      if(stone||f===0)n.box(q(x,.113),top+ht*.47,.176,ht*.49,.178,trim,T.slab,u)
    }else if(f===1||f===4){
      if(level<3&&feature)pediment(n,q,u,x,.222,top+.105,span,ht*(f===4?.731:.55),trim,g==='brick'?ink:c)
    }else{
      n.panel(q(x,.193),u,top+.049,span,.123+f*.021,trim,T.ashlar,.91,.12)
    }
    if(f===5||stone||g==='court'&&level===0){
      for(const side of [-1,1])m.panel(q(x+side*(width*.5+.068),.132),u,y-.014,.115,height+.103,trim,stone?T.ashlar:T.plaster,.06,.762)
    }
    if(f===3||g==='tile'&&f===1||g==='gallery'&&f===4){
      const col=g==='tile'?0x133e88:ink
      n.panel(q(x,.128),u,y-.381,span,.211,col,g==='tile'?T.azulejo:T.screen,span/.23,1)
    }
    // Painted wood shutters are concentrated on gallery houses and tiled
    // streets. Do not paint a blind across an actual window opening.
    if(!w.home&&(g==='gallery'||g==='tile')&&f!==5){
      const size=Math.min(.48,(dx-width)*.5-.219)
      if(size>.163)for(const side of [-1,1]){
        const px=x+side*(width*.5+.103+size*.5)
        if(front&&!level&&Math.abs(px-w.mid)<w.dw*.5+size)continue
        m.panel(q(px,.107),u,y,size,height,ink,T.louver)
      }
    }
  }else if(g==='glass'){
    if(f===0||f===2||f===5)for(const s of [-1,1]){
      m.panel(q(x+s*(width*.5+.063),.154),u,y-.127,.07,height+.223,ink,T.metal)
    }
    if(f===3||f===4||f===5)m.panel(q(x,.167),u,top+.031,span,.081,trim,T.brass)
    if(f===1||f===4)n.panel(q(x,.145),u,y-.229,width,.117,ink,T.metal)
  }else if(wood){
    if(f%2===1||!level)n.panel(q(x,.176),u,top+.038,span,.113,ink,T.wood)
    if(f===2||f===4||f===5){
      n.panel(q(x,.167),u,y-.287,span,.138,trim,T.lace,span/(f===4?.24:.474),1)
    }
    if((f===0||f===3)&&level<=1)n.panel(q(x,.172),u,top+.165,span,.166,trim,T.truss)
    if(f===1||f===2)for(const s of [-1,1])n.panel(q(x+s*(width*.5+.064),.14),u,y,.122,height+.032,trim,T.wood)
  }else{
    const modern=g==='panel'
    const colour=modern&&f%2===0?ink:trim
    if(f!==2)m.panel(q(x,.138),u,y-.173,width+.169,.109,colour,modern?T.precast:T.metal)
    if(f===3||f===2||f===0)m.panel(q(x,.151),u,top+.018,span,.152+f*.028,ink,T.metal)
    if(f===4||f===1||f===2)for(const s of [-1,1])n.panel(q(x+s*(width*.5+.073),.129),u,y-.116,.101,height+.233,colour,T.metal)
    if(feature&&level>0&&level<4&&(k*5+f+level+pattern.columns)%7===0&&dy>=3.04){
      const xx=x+(k%2?-.19:.19)
      n.box(q(xx,.223),y-.52,.801,.386,.41,scale(trim,.85),T.metal,u,true)
      n.panel(q(xx-.056,.439),u,y-.47,.56,.286,iron,T.louver)
    }
  }
}

export function dressWall(tile,f,a,w,signsOnly=false){
  w.open=openFace(tile,f,w)
  w.plaza=!w.front&&w.open&&w.store&&w.len>4.28&&w.facing<-.71
  if(a.glazed){
    if(w.open&&(w.front||w.plaza))streetSigns(tile,a,w)
    return
  }
  if(a.medina)return medinaWall(tile,a,w)
  if(a.chinese)return chineseWall(tile,a,w,f.p)
  // New construction supplies its own joinery. Keep the tenant's regional
  // signs on open frontages and shop walls facing the courtyard market.
  if(!signsOnly){
    crest(tile,a,w)
    piers(tile,a,w)
    levels(tile,a,w)
    if(w.front)portal(tile,a,w)
  }
  if(w.open&&(w.front||w.plaza))streetSigns(tile,a,w)
}
