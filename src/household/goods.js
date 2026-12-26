import {scale} from '../geo.js'
import {T} from '../mesh.js'
import {black,brass,ivory,steel} from '../fitting-tools.js'
import {garments} from '../wardrobe/catalogue.js'
import {inventoryGear} from '../wardrobe/ratings.js'

const hanging=['coat','jacket','midlayer','shirt','dress']
const parcel={thread:0xc65235,cloth:0xf0e7cb,rag:0x836a51,wire:0xab7a45,soap:0xe2c2b2}
function fabric({key,color,pattern,count}){
  const cut=garments[inventoryGear[key]],print=pattern??cut?.pattern
  const shade=color??cut?.color??parcel[key]??0xb78f65
  const tex=print==='check'||print==='tartan'?T.plaid:cut?T.knit:T.cloth
  return {key,count,shade,tex,cut:cut?.id,slot:cut?.slot,stripe:print==='stripe'}
}

// The hanger remains when the last jacket goes. Only actual long garments
// leave the shelf for this rail, always in the same cut priority order.
function rail(g,w,top,base,coat,small){
  const {box,rod,pt,m,face}=g
  const y=top-.12,b=y-.119
  box(0,0,y,w,.023,.023,brass,T.brass)
  box(0,0,b,.017,.124,.016,steel,T.metal)
  for(const s of [-1,1])rod(0,0,b,s*.211,0,b-.112,.016,brass,T.wood,4)
  if(!coat){
    if(!small)box(0,0,b-.115,.418,.018,.017,brass,T.wood)
    return
  }
  const {shade,tex,stripe,slot}=coat
  const length=Math.min(b-base-.055,slot==='coat'||slot==='dress'?.958:slot==='shirt'?.626:.786)
  const hem=b-length,edge=scale(shade,.62)
  const accent=scale(shade,1.36)
  box(0,.01,hem,.307,length-.089,.103,shade,tex)
  m.quad(pt(-.17,.063,b-.112),pt(.17,.063,b-.112),pt(.043,.063,b+.02),pt(-.043,.063,b+.02),shade,tex)
  for(const s of [-1,1]){
    rod(s*.157,.017,b-.12,s*.202,.025,hem+.096,.067,shade,T.cloth,small?4:6,.047,true)
    if(!small){
      rod(s*.202,.025,hem+.103,s*.203,.025,hem+.065,.049,edge,T.knit,6)
      const p=pt(s*.109,.07,b-.093),q=pt(s*.038,.07,b-.008)
      m.tri(pt(0,.07,b-.25),s>0?p:q,s>0?q:p,accent,T.knit)
      face(s*.09,.066,hem+.121,.092,.024,edge,T.knit)
    }
  }
  face(0,.069,hem,.014,length-.104,edge)
  if(stripe)for(let i=0;i<4;i++)face(0,.073,hem+.203+.059*i,.303,.02,ivory)
  if(!small)for(let i=1;i<=4;i++)face(0,.077,hem+.132+i*.075,.016,.016,brass,T.brass)
}

// Each stack occupies one folded bundle. Repeated seams indicate multiple
// copies, with the exact amount and wear comparison on the Search sheet.
function bundle(g,row,w,h,small){
  const {box,face,flat,pole,disc}=g
  const {cut,slot,shade:c,key,tex,count,stripe}=row
  const trim=scale(c,.64),bright=scale(c,1.35),narrow=w<.188
  if(slot==='footwear'){
    for(const s of [-1,1]){
      const X=s*(narrow?.043:.057),width=narrow?.078:.095
      box(X,0,0,width,h*.22,narrow?.196:.216,black)
      box(X,narrow?-.031:-.04,h*.22,width-.001,h*.78,narrow?.118:.136,c,tex)
      box(X,narrow?.061:.066,h*.22,width,h*.39,narrow?.071:.078,c,tex)
      if(!small)for(let j=0;j<2;j++)face(X,.03,h*(.64+.17*j),.072,.005,ivory)
    }
  }else if(cut==='headphones'){
    for(const s of [-1,1]){
      box(s*(narrow?.059:.077),0,0,.043,h*.646,.079,c,T.enamel)
      box(s*(narrow?.064:.08),0,h*.514,.014,h*.486,.041,black)
    }
    box(0,0,h*.83,.151,h*.17,.041,c,T.enamel)
  }else if(slot==='headwear'){
    if(cut==='sunHat'||cut==='strawHat')pole(0,0,0,h*.129,narrow?.083:.103,c,tex,small?7:11)
    else if(cut!=='beanie')box(0,.059,0,.127,h*.11,.09,c,tex)
    pole(0,0,0,h*.83,.079,c,tex,small?6:9,.068)
    pole(0,0,h*.83,h*.17,.068,c,tex,small?6:9,.021)
    face(0,.079,h*.12,.1,h*.2,trim)
  }else if(['eyewear','watch','jewellery'].includes(slot)){
    // Small valuables appear on the soft insert of a presentation box.
    const y=h*.38,r=Math.min(h*.59,.031)
    box(0,0,0,w*.788,y,.119,0x453031,T.cloth)
    if(slot==='eyewear'){
      box(0,.039,y+r,.16,.006,.008,c,T.metal)
      for(const s of [-1,1]){
        disc(s*.045,.045,y+r,r,c,T.metal,7)
        disc(s*.045,.047,y+r,r*.762,0x82949d,T.solid,7)
        box(s*.075,0,y+r,.006,.006,.087,c,T.metal)
      }
    }else if(slot==='watch'){
      flat(0,0,y+.001,.154,.032,trim,T.knit)
      pole(0,0,y,.018,.035,c,T.metal,7)
      pole(0,0,y+.018,.004,.026,ivory,T.solid,7)
      flat(0,.007,y+.023,.006,.018,black)
    }else for(let i=0;i<10;i++){
      const a=i*Math.PI*.2
      flat(.071*Math.cos(a),.041*Math.sin(a),y+.002,.026,.013,c,T.metal,a+Math.PI/2)
    }
  }else if(slot==='backpack'||slot==='shoulderBag'){
    box(0,0,0,w,h,.166,c,T.cloth)
    face(0,.085,h*.058,w*.76,h*.596,trim,T.knit)
    face(0,.087,h*.47,w*.71,h*.167,bright,T.knit)
    if(!small)for(const s of [-1,1])face(s*w*.24,.089,h*.406,.023,h*.312,brass,T.brass)
  }else if(key==='thread'||key==='wire'){
    pole(0,0,0,h*.15,.068,trim,T.wood,6)
    pole(0,0,h*.15,h*.7,.052,c,T.knit,7)
    pole(0,0,h*.85,h*.15,.068,trim,T.wood,6)
  }else{
    box(0,0,0,w,h,.197,c,tex)
    if(slot||key==='cloth'||key==='rag'){
      face(0,.101,h*.19,w*.971,.006,trim,T.knit)
      if(stripe||!small)for(const s of [-1,1])flat(s*w*.372,0,h+.001,.016,.194,stripe?ivory:bright,T.knit)
    }else{
      face(0,.101,0,.024,h,ivory)
      flat(0,0,h+.001,.024,.193,ivory)
    }
  }
  if(!small&&count>1)for(let j=0;j<Math.min(count,5);j++)
    face((j-2)*.021,.111,h*.3,.01,h*.341,ivory,T.knit)
}

function shelf(slot){
  if(slot==='footwear'||slot==='socks')return 0
  if(slot==='shoulderBag'||slot==='backpack'||slot==='gloves')return 1
  if(slot&&!['headwear','eyewear','jewellery','watch','neckwear'].includes(slot))return 2
  return 3
}

export function opened(g,w,d,h,s,bay,tall){
  const {box,face,subframe}=g
  const {goods,reduced}=bay
  const deck=tall?.61:h-.142,step=deck/2
  const front=d/2-.012
  if(tall){
    box(0,0,step-.018,w,.018,d,s.wood,T.wood)
    box(0,0,deck-.026,w,.026,d,s.wood,T.wood)
    box(0,0,0,.018,deck-.019,d-.016,s.wood,T.wood)
    // The roll-top is still visible after a search. A bare rail, empty
    // dividers and a rolled shutter distinguish this from a sealed bay.
    face(0,front,h-.056,w,.056,s.trim,T.wood)
    if(!reduced){
      face(0,front+.002,h-.056,w,.01,brass,T.brass)
      face(0,front+.002,h-.034,w,.009,scale(s.wood,1.34),T.wood)
    }
  }else{
    box(0,0,0,w,deck,d,s.trim,T.wood)
    for(const x of [-1,1])face(x*w*.25,front+.014,.031,w*.5-.04,deck-.058,s.wood,T.wood)
    box(0,0,deck,.018,.099,d,s.wood,T.wood)
    box(0,0,deck,w,.027,.014,s.wood,T.wood)
    g.flat(0,0,deck+.001,w-.011,d-.013,scale(s.wall,.712),T.cloth)
    face(0,front,deck,w,.031,brass,T.brass)
  }
  const bins=[[],[],[],[]]
  let coat
  for(const row of goods){
    const item=fabric(row)
    if(tall&&h-deck>.885&&hanging.includes(item.slot)&&(!coat||hanging.indexOf(item.slot)<hanging.indexOf(coat.slot))){
      if(coat)bins[2].push(coat)
      coat=item
    }else bins[shelf(item.slot)].push(item)
  }
  if(tall)rail(g,w,h,deck,coat,reduced)
  if(!goods.length)return
  for(let i=0;i<4;i++){
    const bin=bins[i],n=bin.length
    if(!n)continue
    const x=(i%2?.25:-.25)*w,y=tall?(i>1?step:0):deck+.002
    const lift=tall?Math.min(i<2?.153:.082,(step-.064)/n):.136/n
    for(let j=0;j<n;j++){
      const row=bin[j],z=tall?front-.14:(i>1?-.25:.25)*d
      bundle(subframe(x,z,y+lift*j),row,Math.min(w*.401,.312),lift-.003,reduced)
    }
  }
}
