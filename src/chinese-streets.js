import {printedSheet} from './chinese-notices.js'
import {at,scale,clamp} from './geo.js'
import {T} from './mesh.js'
import {sweptEave,roofCorners} from './chinese-roofs.js'
import {storeType,streetSigns} from './regional-signs.js'
import {facesWater} from './chinese-rivers.js'

const iron=0x2d3032,vermillion=0xa4271e,brass=0xc59545
const shops=[0xa42122,0x1e5271,0x176653,0x7c1b18,0x284675,0xa7331d,0x294747,0x30272a]
const boards=[0x552a20,0x2f2926,0x203838,0x8c231c,0x8a251a]
const lanterns=[0xb82813,0xd03116,0xc82814,0xb72a16]
const ribs=Array.from({length:8},(_,i)=>{
  const a=i*Math.PI/4
  return [Math.cos(a),Math.sin(a),.713+.287*Math.cos(a*3)]
})
export function lantern(tile,w,x,z,y,r,tint,close=false){
  const n=tile.near,m=close?n:tile.base,p=w.q(x,z)
  // Paper glows through bamboo ribs. Share each ring's 8 vertices
  // between the curved panels, with darker folds next to each collar.
  for(const [h,radius,glow] of [[-.31,.59,.291],[.26,1,.942],[1.37,1,1],[1.91,.59,.358]]){
    const start=m.n
    for(let i=0;i<8;i++){
      const [a,b,fade]=ribs[i]
      m.vertex(at([p[0]+r*radius*a,p[1]+r*radius*b],y+r*h),[a,0,b],0,0,T.light,scale(tint,fade*glow))
      if(h>0){
        const j=start+i,k=start+(i+1)%8
        m.indices.push(j-8,j,k,k,k-8,j-8)
      }
    }
  }
  for(const level of [-.47,1.89])n.pole(p,y+r*level,r*.19,r*.65,brass,T.brass,6)
  n.pole(p,y+r*2.04,r*1.087,.014,iron,T.metal,3,.014,false)
  n.pole(p,y-r*1.59,r*1.13,r*.226,vermillion,T.cloth,5,r*.093,false)
  n.pole(p,y-r*.755,r*.14,r*.138,brass,T.brass,4,r*.138,false)
}

// Match a stall's outer edge and four existing supports. Its sales
// counter, collision, customer approach and loot stay on the market grid.
export function coveredStall(tile,q,u,y){
  const m=tile.base,wood=0x5d271b,roof=0x413f3b
  for(const side of [-1,1]){
    const face={u,q:(x,z)=>q(x,z*side),flare:.306}
    sweptEave(tile,face,0,4.212,y+3.243,1.936,.261,roof,wood)
    m.wall(q(-2.403,side*1.887),q(2.403,side*1.887),y+2.389,.317,wood,T.wood,1.73,.187)
    m.wall(q(side*2.067,-1.886),q(side*2.067,1.886),y+2.39,.316,wood,T.screen,10,1)
    const post=side*1.886
    tile.near.beam(at(q(post,-1.777),y+2.549),at(q(post,-2.166),y+2.549),.032,wood,T.wood,4)
    lantern(tile,{q},post,-2.102,y+2.073,.157,lanterns[0],true)
  }
  m.beam(at(q(-2.206,0),y+3.299),at(q(2.206,0),y+3.299),.089,roof,T.clay,5)
}

function flowers(tile,w,x,z,y,span,flower){
  const {q,u}=w,n=tile.near
  n.box(q(x,z),y,span,.156,.19,0x955239,T.clay,u)
  const size=Math.min(1.095,span*1.08)
  // Two leaf cards and coloured petals above the trough. The trough
  // itself is flush with the sill or outside a balcony rail.
  for(const side of [-1,1]){
    const a=x+side*size*.196
    n.quad(at(q(a-.322,z-.047),y+.101),at(q(a+.322,z-.047),y+.11),
      at(q(a+.337,z+.117),y+.367+side*.086),at(q(a-.388,z+.102),y+.437),side>0?0x59813b:0x768839,T.leaf)
    if(flower)n.panel(q(a,z+.111),u,y+.223,.334,.143,flower,T.leaf)
  }
}

export function chineseGate(tile,a,w){
  const {q,u,y,mid,dw,len,dy,store}=w,m=tile.base,n=tile.near
  const {chinese,seed,pattern,ink,roof}=a,modern=chinese==='avenue'
  const entry=pattern.entrance,centre=len*.5
  const color=modern?shops[(seed>>>6)%shops.length]:boards[(seed>>>7)%boards.length]
  const wood=modern?iron:ink
  // Hang the lanterns beyond the text so they don't obscure the shop name.
  let run=dw*.5+.37,offset=mid
  if(store){
    const title=w.title||storeType('zh',w.type,seed)
    const span=Math.min(len-.142,Math.max(dw+.74,Math.min(7.9,Array.from(title).length*(modern?1.034:.831)+1.12)))
    const x=clamp(mid,span*.5+.051,len-span*.5-.051),h=modern?.665:.481
    run=span*.5+.13
    offset=x
    const bottom=y+2.538
    const rail=modern?scale(color,.66):wood
    const board=modern?len-.076:span+.094,bx=modern?centre:x
    m.box(q(bx,.177),bottom-.055,board,h+.122,.384,color,T.metal,u,true)
    const tone=modern?0xfff4dc:0xffdb8a
    const options={ink:tone,glow:modern||entry===1}
    if(w.chain)options.local=title
    tile.label?.(q(x,.381),u,bottom,span,h,w.chain||title,color,w.flip,options)
    for(const offset of [-.079,h+.015])m.panel(q(bx,.401),u,bottom+offset,board,.064,rail,T.metal)
    if(modern){
      const dz=.591+entry*.198
      m.box(q(centre,dz*.5),bottom-.088,len,.074,dz,rail,T.metal,u,true)
      m.panel(q(centre,dz+.011),u,bottom-.083,len-.042,.024,tone,T.tube)
      for(const sign of [-1,1]){
        const free=(sign===1?len-x:x)-span*.5
        if(free<1.86||entry===2)continue
        const text=sign>0?storeType('zh',w.type,seed):w.number?w.number+'号':'欢迎光临'
        if(text===title)continue
        tile.label?.(q(x+sign*(span+free)*.5,.38),u,bottom+.147,Math.min(free-.28,3.12),.434,text,color,w.flip,{ink:tone})
      }
    }
  }
  const center=store?centre:mid
  const span=store?len-.132:Math.min(len-.09,dw+1.146+.373*entry)
  const x=clamp(center,span*.5+.02,len-span*.5-.02)
  const height=store?y+Math.min(3.511,dy+.39):y+2.965+entry*.067
  if(!modern){
    sweptEave(tile,w,x,span,height,store?1.124:.743+.082*entry,store?.22:.171,roof,ink)
    // Flank the entrance with raised doorposts, an inscribed pair of
    // couplets or a simple carved cross rail, leaving the whole leaf free.
    if(!store&&entry!==1)n.panel(q(mid,.259),u,y+2.382,dw+.347,.16,ink,T.screen,7,1)
  }else if(!store){
    m.box(q(x,.378),y+2.52,span,.125,.846,a.trim,T.metal,u,true)
    m.panel(q(x,.832),u,y+2.567,span,.037,0xadc2bd,T.metal)
  }
  const hanging=w.open&&(!modern&&(store||seed%3!==1)||modern&&seed%7===1)
  for(const side of [-1,1]){
    const post=mid+side*(dw*.5+.108)
    if(post<.092||post>len-.092)continue
    m.panel(q(post,.234),u,y+.028,.167,2.42,wood,T.wood)
    if(!modern&&entry!==2){
      const text=side*w.flip>0?'福临吉祥地':'春到幸福家'
      tile.label?.(q(post,.244),u,y+.441,.132,1.503,text,vermillion,w.flip,{vertical:true,ink:0xffdc83})
    }
    if(!hanging)continue
    const pos=clamp(offset+side*run,.28,len-.28)
    if(Math.abs(pos-mid)<dw*.5+.271||store&&Math.abs(pos-offset)<run-.35)continue
    const r=modern?.165:store?.221+entry*.013:.174
    lantern(tile,w,pos,modern?.564:store?.859:.673,(modern?y+2.46:height-.29)-r*2.91,r,lanterns[seed%4])
  }
}

// The cut list comes from the playable room. A notice case or tiled vase
// can only occupy a solid pier, even after a pane is broken or repaired.
export function chineseDisplay(tile,a,w,holes){
  if(!w.open||!w.store||!w.front)return false
  const {q,u,len,y,mid,dw,flip}=w,{seed,pattern,chinese,ink}=a,n=tile.near
  let start=0,span=0,x=0
  for(let i=0;i<=holes.length;i++){
    const cut=holes[i]
    const end=cut?cut.x-cut.w*.5:len
    if(end-start>span){span=end-start;x=(start+end)*.5}
    if(cut)start=cut.x+cut.w*.5
  }
  if(span<.87||Math.abs(mid-x)<dw*.5+.412)return false
  const modern=chinese==='avenue',tall=pattern.entrance===1||span<1.263
  const tone=seed%2?0x8a2018:ink
  const width=Math.min(span-.393,tall?.53:1.557)
  const height=tall?1.378:1.046
  const bottom=y+(tall?.697:.864)
  tile.base.box(q(x,.173),bottom,width,height,.106,tone,T.wood,u)
  if(tall){
    tile.label(q(x,.241),u,bottom+.051,width-.063,height-.102,storeType('zh',w.type,seed),tone,flip,{vertical:true,ink:0xffedaf})
  }else{
    const head=seed%2?'店内公告':'公告栏'
    tile.label(q(x,.24),u,bottom+height-.317,width-.062,.293,head,tone,flip,{ink:0xffdf96})
    const count=Math.max(1,Math.round(width/.435)),step=(width-.094)/count
    for(let k=0;k<count;k++){
      const pos=x+(k-(count-1)*.5)*step
      printedSheet(tile,w,pos,.235,bottom+.057,step-.029,.611,(1+(seed%2?3:1)*k)%4)
    }
    n.box(q(x,.18),bottom+height-.016,width+.106,.063,.387,ink,T.metal,u,true)
  }
  if(!modern&&!a.city.frozen){
    const shift=Math.min(.636,(span-.638)*.5)
    const pos=x+Math.sign(x-mid)*shift,p=q(pos,.291)
    const base=tile.h(p)
    if(Math.abs(base-y)>.62)return true
    n.pole(p,base-.058,.424,.164,0xb1744c,T.clay,7,.256,false)
    n.pole(p,base+.331,.073,.261,0x8d503b,T.clay,7,.27)
    for(const side of [-1,1]){
      n.quad(at(q(pos-.396,.249-side*.154),base+.301),at(q(pos+.401,.249+side*.154),base+.311),
        at(q(pos+.548,.367+side*.205),base+1.012),at(q(pos-.463,.367-side*.221),base+1.229),side===1?0x4c6e26:0x75872b,T.leaf)
    }
    if(seed%2)n.panel(q(pos,.473),u,base+.707,.556,.317,0xe33869,T.leaf)
  }
  return true
}

function airConditioner(tile,w,x,y,seed){
  const {q,u}=w,n=tile.near,d=.392
  const paint=seed%2?0xc6c0ac:0xdbd7ca
  n.box(q(x,.225),y,.84,.447,d,paint,T.metal,u,true)
  n.panel(q(x-.082,.434),u,y+.049,.546,.351,0x505054,T.louver)
  n.panel(q(x+.291,.441),u,y+.296,.144,.055,0x1b5c76,T.metal)
  for(const side of [-.272,.272])n.box(q(x+side,.226),y-.048,.054,.054,.455,iron,T.metal,u)
  n.beam(at(q(x+.438,.137),y+.082),at(q(x+.53,.066),y-.127),.032,0xb6af9c,T.cloth,4)
}

function balcony(tile,a,w,level){
  const {q,u,len,y,dy,cols}=w,{ink,chinese,pattern,seed}=a,m=tile.base,n=tile.near
  const modern=chinese==='avenue',wharf=chinese==='wharf'
  const k=pattern.balcony
  if(!w.open||!(w.front||w.plaza||w.river)||len<3.19||!wharf&&(k===7||level>3)||modern&&a.office)return
  if(!wharf&&(k===0&&level>1||k===6&&level%2===0||modern&&k===3&&level%2===1))return
  const count=w.river||wharf&&k%3!==1||k===0||k===6?cols:k===3?1:Math.ceil(cols*(k===5?.67:.5))
  const left=k===2||k===4&&level%2?cols-count:k===3?Math.floor((cols-count)/2):0
  const width=count*len/cols-.327,x=(left+count*.5)*len/cols
  const d=(wharf?.893:.558)+k*.047,h=.826+k%4*.037
  const base=y+level*dy+(w.front&&w.store&&level===1?.262:.085)
  const color=wharf?(seed%5===3?0x803022:ink):0x3a3934,floor=wharf?T.wood:T.slab
  const beam=level+1===w.levels?w.top-.561:base+dy-.288
  const railing=wharf&&k%2===0?T.screen:T.iron
  m.box(q(x,d*.5),base,width,.156,d,wharf?ink:scale(a.c,.831),floor,u,true)
  m.panel(q(x,d-.049),u,base+.155,width,h,color,railing,Math.round(width/(railing===T.iron?.178:.408)),1)
  m.panel(q(x,d-.031),u,base+.095+h,width,.067,color,T.wood)
  for(const side of [-1,1]){
    const end=x+side*(width*.5-.036)
    n.wall(q(end,.045),q(end,d-.042),base+.156,h,color,railing,5,1)
    const rise=wharf?beam-base+.017:h
    m.panel(q(end,d+.002),u,base+.15,.092,rise,color,T.wood)
    n.wall(q(end+side*.042,d-.101),q(end+side*.042,d+.002),base+.15,rise,color,T.wood)
  }
  if(wharf){
    m.panel(q(x,d-.039),u,beam,width,.177,color,T.wood,width/2,.116)
    n.panel(q(x,d-.063),u,beam-.205,width,.227,color,T.screen,Math.ceil(width/.43),1)
    for(let j=1;j<count;j++)m.panel(q(x+width*(j/count-.5),d-.029),u,base+.164,.118,beam-base,color,T.wood,.055,1)
  }
  if(!a.city.frozen&&(seed+level)%3!==1){
    const hue=seed%2?0xac3553:0xe7b585
    const start=width*(level%2?.256:-.256)
    flowers(tile,w,x+start,d+.035,base+h,1.09,hue)
    if(width>4.6&&k%2)flowers(tile,w,x-start,d+.035,base+h,1.23,hue)
  }
  // Strings of paper lamps hang from a bracket beside the timber gallery,
  // leaving both the projecting shop sign and the passage below it clear.
  if(wharf&&!w.plaza&&level===1&&seed%3!==0){
    const dx=x+(seed%2?1:-1)*(width*.5-.17),front=d+.239
    n.beam(at(q(dx,.12),beam+.021),at(q(dx,front+.142),beam+.021),.044,ink,T.wood,4)
    for(let i=0;i<2+seed%2;i++)lantern(tile,w,dx,front,beam-.46-i*.635,.166,lanterns[seed%4],true)
  }
}

function serviceDrops(tile,a,w){
  if(!w.open||!w.front||w.levels<2||w.len<6.42||a.seed%3===0||a.chinese==='wharf')return
  const {q,len,dy,y}=w,n=tile.near,h=y+dy+1.903
  for(const x of [.291,len-.291])n.beam(at(q(x,.05),h-.372),at(q(x,1.315),h+.15),.036,iron,T.metal,4)
  for(let k=0;k<2+a.variant%2;k++){
    const wire=t=>at(q(.29+t*(len-.58),1.269-.13*k),h+.126-k*.055-(.336+.086*k)*4*t*(1-t))
    for(let j=0;j<4;j++)n.beam(wire(j/4),wire((j+1)/4),.016,iron,T.metal,3)
  }
}

export function chineseWall(tile,a,w,ring){
  const {chinese,pattern,ink,trim,roof}=a,{q,u,y,top,dy,len,levels,cols,front,store,mid,dw}=w
  const m=tile.base,n=tile.near,modern=chinese==='avenue',timber=chinese==='wharf'
  const {crown,columns,entrance}=pattern
  w.river=timber&&facesWater(tile,w)
  // Continue framed bays around open corners, but only a flat course
  // crosses a common party wall. All posts line up between real windows.
  const edge=.096+columns*.018
  const gap=len/cols
  for(let i=0;i<=cols;i++){
    const end=!i||i===cols
    if(!end&&(!w.open||i%(1+columns%3)))continue
    const x=clamp(i*gap,edge*.61,len-edge*.61)
    const raised=front&&(Math.abs(mid-x)<dw*.5+edge+.21||w.bay&&Math.abs(mid+w.bay.offset-x)<w.bay.w*.5+edge+.21)
    const bottom=y+(raised?dy+.133:.096)
    const h=top-bottom-.119
    if(h<.271)continue
    if(w.home&&!raised)w.posts?.push([x-edge*.5,x+edge*.5])
    const tone=modern?columns%2?trim:scale(a.c,.718):ink
    const mat=modern?T.metal:T.wood
    m.panel(q(x,.111),u,bottom,edge,h,tone,mat,.078,h*.431)
    if(w.open&&(front||end&&timber)){
      n.wall(q(x-edge*.5,.013),q(x-edge*.5,.11),bottom,h,tone,mat)
      n.wall(q(x+edge*.5,.013),q(x+edge*.5,.11),bottom,h,tone,mat)
      if(!raised)n.panel(q(x,.128),u,bottom-.063,edge+.034,.368,0x625f59,T.ashlar)
    }
  }
  if(modern){
    const deep=.184+.042*(crown%4)
    m.box(q(len*.5,deep*.46),top-.297,len+.044,.254,deep,trim,T.metal,u,true)
    m.panel(q(len*.5,deep+.011),u,top-.287,len,.05+.011*crown,scale(a.c,1.14),T.slab)
    if(!w.pitched){
      const h=.271+.123*(crown%4)
      m.panel(q(len*.5,.064),u,top-.081,len,h,scale(a.c,.87),T.precast)
      if(crown>=4)m.box(q(len*.5,0),top+h-.089,len+.093,.104,.379,trim,T.metal,u)
    }
  }else if(w.open){
    const deep=timber?1.287+.054*(crown%4):.758+.087*(crown%4)
    sweptEave(tile,w,len*.5,len,top-.038,deep,.136+.064*crown,roof,ink,roofCorners(w,ring))
  }else m.panel(q(len*.5,.127),u,top-.255,len,.26,ink,T.wood)
  for(let l=1;l<levels;l++){
    const h=y+l*dy
    m.panel(q(len*.5,.138),u,h-.167,len,.203+entrance*.021,modern?scale(a.c,.823):ink,modern?T.slab:T.wood,len/2.58,.14)
    if(l<=4)balcony(tile,a,w,l)
  }
  if(front)chineseGate(tile,a,w)
  if(front||w.plaza||w.river){
    if(modern&&w.open)streetSigns(tile,a,w)
    else if(w.river||w.plaza){
      if(w.river&&levels>1)sweptEave(tile,w,len*.5,len,y+dy+.253,1.11,.226,roof,ink)
      if(store&&w.title&&len>3.5){
        const width=Math.min(len-.45,Array.from(w.title).length*.587+.41)
        m.box(q(len*.5,.152),y+2.375,width+.093,.563,.315,ink,T.wood,u,true)
        tile.label(q(len*.5,.325),u,y+2.407,width,.486,w.title,ink,w.flip,{ink:0xe6b559})
      }
    }
    if(!modern&&w.open&&front&&store&&levels>=3&&a.seed%3===1){
      const depth=.89+.071*entrance
      sweptEave(tile,w,len*.5,len,y+dy*2-.032,depth,.166+.033*crown,roof,ink)
    }
    serviceDrops(tile,a,w)
  }
}

// All infill ends at the real sill and head. Nothing remains suspended
// in a shattered pane or over the wall opening when someone climbs in.
export function chineseWindow(tile,a,w,k,x,width,height,y,level){
  if(!w.open||level>6||width<.788)return
  const {q,u,len,cols,dy,front,store}=w
  const {chinese,pattern,seed,ink}=a,style=pattern.windows
  const modern=chinese==='avenue',feature=front||w.plaza||w.river
  const n=tile.near,m=feature?tile.base:n,span=Math.min(len/cols-.163,width+.26)
  const head=y+height
  if(front&&store&&!level){
    for(const side of [-1,1])n.panel(q(x+side*(width*.5+.059),.189),u,y-.13,.113,height+.193,ink,T.wood)
    return
  }
  const fascia=modern?T.metal:T.wood
  m.panel(q(x,.179),u,head+.042,span,.08+.018*style,ink,fascia,span/2,.09)
  if(!modern||style%2)n.panel(q(x,.17),u,y-.187,span,.121,ink,fascia,span/2,.09)
  if(!feature||level>3)return
  if(!modern){
    if(style!==1&&style!==5){
      const rows=Math.ceil(span/(.237+.035*style))
      n.panel(q(x,.158),u,head+.119,span-.076,.238,ink,T.screen,rows,1)
    }
    if(style===0||style===1||style===4){
      for(const side of [-1,1])n.panel(q(x+side*(width*.5+.067),.147),u,y-.125,.131,height+.259,ink,T.wood,.073,.84)
    }
    if(!level&&!a.city.frozen&&(k+seed)%3!==0){
      flowers(tile,w,x,.219,y-.263,Math.min(1.215,width),seed%3?0xdc5185:0xffc46f)
    }
  }
  const sequence=(k*3+level*11+style+pattern.columns)%7
  if(level>0&&dy>=3.01&&sequence<(modern?3:1)&&!a.office){
    const edge=k%2===1?-.182:.182
    airConditioner(tile,w,x+edge,y-.588,seed+k)
  }
}
