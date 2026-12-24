import {scale,TAU} from './geo.js'
import {T} from './surfaces.js'

// The shelf is still a single container. Keep its empty trays, labels,
// glass and carpentry. Thinning one shelf never changes another's seed.
const show=(state,i)=>!state||state===1&&i%3!==0
const brass=0xbe9557,cream=0xeee1c2,iron=0x494744
const glass=0xbed0cc
const fruit=[0x9c3c27,0xb88731,0x7b913f,0x85372a,0xbb522e]
const petals=[0x8e3540,0xc686a5,0xd4a139,0xf1e4d5,0x836b99,0xbd6052]

function cob(g,x,z,b,tone){
  const {pole,rod}=g
  pole(x,z,b,.059,.089,tone,T.cloth,9,.123,false)
  pole(x,z,b+.059,.055,.123,scale(tone,1.075),T.cloth,9,.094,false)
  pole(x,z,b+.114,.029,.094,scale(tone,1.132),T.cloth,9,.059,true)
  for(const i of [-1,0,1]){
    const X=x+i*.039
    rod(X-.023,z-.054,b+.142,X+.023,z+.054,b+.142,.009,0xdcc091,T.solid,4,.006)
  }
}

function bakewell(g,x,z,b){
  const {pole,rod,inset}=g
  pole(x,z,b,.072,.093,0xb96c2e,T.cloth,10,.124)
  inset(x,z,b+.073,.107,0x872d32,T.solid)
  for(const sign of [-1,1])for(const i of [-1,0,1]){
    const L=.075-.009*Math.abs(i),a=i*.035
    rod(x-L+a,z+sign*(L+a),b+.078,x+L+a,z+sign*(-L+a),b+.078,.008,0xe7bb72,T.cloth,4)
  }
}

function victoria(g,x,z,b){
  const {pole}=g
  pole(x,z,b,.014,.103,brass,T.brass,9)
  pole(x,z,b+.014,.055,.024,cream,T.porcelain,8,.041)
  pole(x,z,b+.069,.018,.159,cream,T.porcelain,12,.197)
  pole(x,z,b+.087,.046,.146,0xc08845,T.cloth,12,.156)
  pole(x,z,b+.133,.014,.154,0x87322f,T.cloth,12,.156)
  pole(x,z,b+.147,.027,.153,cream,T.cloth,12,.149)
  pole(x,z,b+.174,.048,.149,0xc58947,T.cloth,12,.152)
  pole(x,z,b+.222,.015,.152,0xf2e4c7,T.cloth,12,.141)
  for(let j=0;j<8;j++){
    const a=j*TAU/8
    pole(x+.114*Math.cos(a),z+.114*Math.sin(a),b+.234,.026,.017,0x942d33,T.cloth,5,.011)
  }
}

function tea(g,x,z,b,s){
  const {pole,rod}=g
  pole(x,z,b,.092,.071,cream,T.porcelain,10,.123,false)
  pole(x,z,b+.092,.083,.123,cream,T.porcelain,10,.079)
  pole(x,z,b+.085,.017,.126,s.ink,T.porcelain,10,.123,false)
  pole(x,z,b+.175,.033,.09,cream,T.porcelain,10,.035)
  pole(x,z,b+.208,.022,.022,brass,T.brass,8)
  rod(x-.075,z,b+.064,x-.183,z,b+.184,.043,cream,T.porcelain,7,.024,true)
  rod(x+.086,z,b+.137,x+.165,z,b+.135,.016,s.ink,T.porcelain)
  rod(x+.165,z,b+.135,x+.162,z,b+.058,.016,s.ink,T.porcelain)
  rod(x+.162,z,b+.058,x+.093,z,b+.067,.016,s.ink,T.porcelain)
  for(const sign of [-1,1]){
    const X=x+sign*.287
    pole(X,z,b,.013,.066,cream,T.porcelain,9,.083)
    pole(X,z,b+.013,.067,.038,cream,T.porcelain,9,.064)
    pole(X,z,b+.079,.009,.064,s.ink,T.porcelain,9)
    g.inset(X,z,b+.089,.055,0x644535,T.solid)
  }
}

function pastryTray(g,f,s,cafe,state,x,b,row,side){
  const {box}=g
  box(x,.017,b,.804,.026,.515,iron,T.metal)
  box(x,.016,b+.026,.783,.005,.497,cream,T.cloth)
  if(state===2)return
  const height=b+.031
  if(cafe&&row){
    if(side>0)tea(g,x,.017,height,s)
    else if(!state)victoria(g,x,.014,height)
    return
  }
  const k=(f.stock||0)+row+(side>0?1:0)
  for(let j=-1;j<=1;j++){
    if(!show(state,j+k))continue
    const X=x+j*.253
    if(cafe||k%2===1)bakewell(g,X,.067,height)
    else cob(g,X,.067,height,j?0xb87938:0x95572f)
  }
}

export function bakeryDisplay(g,f,s,cafe,state,coarse){
  const {w,h,d}=f,{box,face,rod,pt,m}=g,W=w/2,D=d/2
  const stain=cafe?s.ink:s.wood
  box(0,0,.005,w-.116,.104,d-.094,s.trim,T.wood)
  box(0,0,.104,w-.033,.389,d-.063,stain,T.wood)
  box(0,-D+.043,.479,w-.087,h-.529,.045,s.trim,T.wood)
  box(0,-.088,h-.065,w,.065,d-.176,stain,T.wood,0,true)
  // Rolled glass between brass ribs, turning over the top at the same
  // height as the luminous strip registered by the room renderer.
  const points=[[D-.022,.492],[D-.022,h-.246],[D-.046,h-.154],[D-.093,h-.091],[D-.176,h-.052]]
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[c,e]=points[i]
    m.quad(pt(-W+.041,a,b),pt(W-.041,a,b),pt(W-.041,c,e),pt(-W+.041,c,e),glass,T.partitionGlass)
    for(const x of [-W+.046,0,W-.046])
      rod(x,a,b,x,c,e,x?.013:.009,brass,T.brass,5)
  }
  for(const side of [-1,1]){
    const x=side*(W-.047)
    box(x,-.011,.471,.058,h-.523,d-.09,s.wood,T.wood)
    if(!coarse)box(x,D-.073,.081,.061,.391,.049,s.trim,T.wood)
  }
  const levels=[.525,.877]
  for(const [row,b] of levels.entries()){
    box(0,0,b-.046,w,.046,d-.011,stain,T.wood,0,true)
    box(0,D-.026,b-.026,w-.017,.016,.042,brass,T.brass)
    for(const side of [-1,1]){
      const x=side*.442
      if(!coarse){
        pastryTray(g,f,s,cafe,state,x,b,row,side)
        face(x,D-.002,b-.052,.173,.061,cream,T.cloth)
        face(x,D,b-.021,.092,.006,iron)
        face(x,D,b-.036,.064,.006,iron)
      }else if(show(state,row+side))box(x,0,b,.691,.146,.342,cafe?cream:0xc38146,T.cloth)
    }
  }
  box(0,D-.081,h-.097,w-.144,.02,.027,0xffdda7,T.light)
  if(coarse)return
  for(const x of [-w/3,0,w/3]){
    face(x,D-.029,.153,w/3-.116,.264,s.trim,T.wood)
    face(x,D-.026,.172,w/3-.153,.222,scale(stain,1.143),T.wood)
    rod(x-.071,D-.009,.351,x+.071,D-.009,.351,.009,brass,T.brass,5,.009,true)
    for(const dx of [-.06,.06])rod(x+dx,D-.035,.351,x+dx,D-.009,.351,.011,brass,T.brass)
  }
}

function bottle(g,x,z,b,c,hue){
  const {pole,face}=g
  pole(x,z,b,.179,.043,c,T.glass,7,.044,false)
  pole(x,z,b+.179,.037,.044,c,T.glass,7,.019,false)
  pole(x,z,b+.216,.064,.019,c,T.glass,7,.017,false)
  pole(x,z,b+.28,.019,.021,hue,T.enamel,6)
  face(x,z+.045,b+.069,.062,.077,cream,T.cloth)
  face(x,z+.046,b+.113,.057,.022,hue,T.solid)
}

function marmalade(g,x,z,b,c,lid){
  g.pole(x,z,b,.15,.064,c,T.glass,7,.065,false)
  g.pole(x,z,b+.15,.026,.067,lid,T.enamel,7)
  g.face(x,z+.066,b+.05,.094,.064,cream,T.cloth)
  g.face(x,z+.067,b+.077,.053,.014,0x704527)
}

// In the old pub the narrowest bay is a mirrored back-bar. For other
// trades the same shelves carry tea, preserves, seed packets or crocks.
export function pantry(g,f,s,kind,state,coarse){
  const {box,face,pole}=g,{w,d,h}=f
  const bar=kind==='pub',florist=kind==='florist',wood=bar?s.wood:s.cabinets
  const z=d*.5
  box(0,-z+.031,.061,w-.071,h-.103,.062,s.trim,T.wood)
  if(bar)face(0,-z+.066,.299,w-.176,h-.398,0xb4bcb5,T.frosted)
  box(0,0,h-.068,w,.068,d,wood,T.wood,0,true)
  for(const side of [-1,1])box(side*(w/2-.056),0,.009,.087,h-.043,d-.018,wood,T.wood)
  for(let t=0;t<4;t++){
    const b=.143+t*(h-.217)/4
    box(0,0,b-.044,w-.104,.044,d-.043,s.wood,T.wood,0,true)
    if(coarse){
      if(show(state,t))box(0,.014,b,w-.241,.218,d-.209,bar?0x38352a:fruit[t],T.solid)
      continue
    }
    face(0,z-.019,b-.041,w-.209,.017,brass,T.brass)
    const n=bar?8:6,row=t+(f.stock||0)
    for(let i=0;i<n;i++){
      if(!show(state,i+row)||(2*i+row)%13===0)continue
      const x=(w-.219)*((i+.5)/n-.5),mid=z-.157
      const c=fruit[(Math.floor(i/3)+row)%fruit.length]
      if(bar)bottle(g,x,mid,b,i<3?0x443928:t%2?0x364638:0x573f24,c)
      else if(florist&&t%2){
        pole(x,mid,b,.134,.049,0xa65a37,T.clay,7,.08,false)
        pole(x,mid,b+.134,.041,.088,0xb7653c,T.clay,7)
        g.inset(x,mid,b+.176,.071,0x572f1e,T.solid,7)
      }else if(florist||t%2){
        box(x,mid,b,.155,.236,.137,florist?cream:c,T.cloth)
        face(x,mid+.071,b+.153,.122,.046,s.ink)
        if(florist)g.disc(x,mid+.071,b+.091,.04,c,T.cloth,7)
      }else marmalade(g,x,mid,b,c,i%2?s.ink:cream)
    }
  }
}

function apple(g,x,z,b,c){
  g.pole(x,z,b,.065,.048,c,T.solid,6,.063,false)
  g.pole(x,z,b+.065,.041,.063,scale(c,1.075),T.solid,6,.033)
  g.rod(x,z,b+.097,x+.007,z,b+.129,.004,0x4e3924,T.wood,4)
}

export function marketStand(g,f,s,state,coarse){
  const {w,h,d}=f,{box}=g
  const shelf=f.produce?2:3,step=(h-.224)/shelf
  box(0,0,.007,w-.106,.156,d-.102,s.trim,T.wood)
  box(0,0,.162,w-.067,h-.21,.096,s.cabinets,T.wood)
  box(0,0,h-.063,w,.063,.196,s.trim,T.wood)
  for(const side of [-1,1])box(side*(w/2-.036),0,.147,.071,h-.155,.195,s.trim,T.wood)
  for(let j=0;j<shelf;j++){
    const b=.201+j*step,D=d*.5-j*.037
    box(0,0,b-.047,w,.047,D*2,s.wood,T.wood,0,true)
    for(const side of [-1,1]){
      const q=side===1?g:g.subframe(0,0,0,Math.PI)
      const row=j+(f.stock||0)+(side>0?1:2)
      const fresh=f.produce||row%2===0
      q.box(0,D-.028,b,w,.088,.053,fresh?s.wood:s.ink,T.wood)
      if(coarse){
        if(show(state,j+side))q.box(0,D*.579,b,w-.102,.154,D-.13,fruit[row%fruit.length],T.cloth)
        continue
      }
      const n=3
      for(let i=0;i<n;i++){
        const step=w/n,x=step*(i-1)
        const c=fruit[(row+i)%fruit.length]
        q.box(x-step/2+.019,D*.563,b,.037,.138,D-.066,s.wood,T.wood)
        q.face(x,D+.001,b+.018,.172,.056,cream,T.cloth)
        q.face(x,D+.003,b+.037,.077,.011,iron)
        for(let k=-1;k<=1;k++){
          const X=x+k*step*.279
          if(!show(state,row+i+k))continue
          if(fresh)apple(q,X,D-.137,b,c)
          else marmalade(q,X,D-.137,b,c,i?cream:s.ink)
        }
      }
    }
  }
}

export function flowerPail(g,x,z,b,hue,seed,state){
  const {pole,rod,pt,m}=g,metal=seed%2?0x939b97:0x747970
  pole(x,z,b,.219,.091,metal,T.metal,9,.135,false)
  pole(x,z,b+.204,.029,.139,scale(metal,1.18),T.metal,9,.14,false)
  g.inset(x,z,b+.218,.136,0x384234,T.solid,9)
  for(const h of [.028,.173])pole(x,z,b+h,.012,.099+h*.21,metal,T.metal,9,.1+h*.21,false)
  for(const s of [-1,1])rod(x+s*.127,z,b+.17,x+s*.084,z+.114,b+.063,.006,iron,T.metal,4)
  rod(x-.084,z+.114,b+.063,x+.084,z+.114,b+.063,.008,iron,T.metal,5)
  if(state===2)return
  for(let j=0;j<8;j++){
    if(!show(state,j))continue
    const a=j*2.4+(seed%47),dx=Math.cos(a),dz=Math.sin(a)
    const d=j===0?0:j%2?.145:.089
    const X=x+d*dx,Z=z+d*dz,B=b+.514-.081*(j%3)*.5
    const stem=0x536239
    rod(x+d*.24*dx,z+d*.24*dz,b+.196,X,Z,B,.005,stem,T.wood,4)
    for(const sign of [-1,1]){
      const mid=pt((X+x)/2,(Z+z)/2,B-.157)
      const tip=pt(X+sign*dz*.065,Z-sign*dx*.065,B-.022)
      const l=pt(X+dx*.036,Z+dz*.036,B-.101)
      m.tri(mid,l,tip,sign>0?0x677136:0x475c39,T.cloth)
    }
    // Folded petals, with lifted rims around the darker heart.
    const colour=j%4?hue:0xe3cbad,centre=pt(X,Z,B)
    for(let i=0;i<6;i++){
      const edge=t=>pt(X+.048*Math.cos(t+a),Z+.048*Math.sin(t+a),B+.017)
      const L=i*TAU/6
      m.tri(centre,edge(L),edge(L+TAU/6-.091),scale(colour,i%2?1.11:.94),T.cloth)
    }
    pole(X,Z,B+.002,.011,.018,0xba8739,T.solid,5,.011)
  }
}

export function flowerStand(g,f,s,seed,coarse){
  const {w,d,h}=f,level=h-.572
  const {box,pole}=g
  for(const x of [-1,1])for(const z of [-1,1])
    box(x*(w/2-.067),z*(d/2-.054),0,.065,level,.067,s.trim,T.wood)
  box(0,0,level-.064,w,.064,d,s.wood,T.wood)
  for(let j=0;j<4;j++){
    const x=w*((j+.5)/4-.5),z=(j%2?1:-1)*d*.218
    const hue=petals[(seed+j)%petals.length]
    if(!coarse)flowerPail(g,x,z,level,hue,seed+j,0)
    else{
      pole(x,z,level,.221,.098,iron,T.metal,6,.136)
      pole(x,z,level+.215,.23,.088,0x50653e,T.solid,6,.16)
      pole(x,z,level+.445,.078,.165,hue,T.cloth,6,.142)
    }
  }
}
