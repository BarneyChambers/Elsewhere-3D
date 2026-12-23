import {parcelUV} from './parcel-print.js'
import {add,at,basis,normal,scale} from './geo.js'
import {T} from './mesh.js'
import {mural} from './frontage.js'

const steel=0x81807b,ink=0x272828,chalk=0xdfd7b7,wood=0x9f7752,red=0xa83c22,brass=0xbf8a41

// The shop's local Z always points into the street. Keep tables low and
// below the sill, the shop name overhead and the centre free to walk.
export function streetCanopy(tile,shop,q,u,x,w,y){
  const m=tile.base,n=tile.near
  const deep=shop.index===1?1.64:1.217
  const {ink:paint,trim}=shop
  const service=[0,2,5].includes(shop.index)
  const frame=service?0x4a4840:paint
  m.box(q(x,deep*.51),y+2.35,w,.102,deep,frame,T.seam,u,true)
  m.box(q(x,deep),y+2.19,w+.053,.267,.148,paint,T.metal,u,true)
  n.box(q(x,deep+.048),y+2.23,w+.081,.063,.091,trim,T.metal,u,true)
  if(!service){
    for(const j of [0,1]){
      const a=w-.282-j*.232
      n.box(q(x,deep-.027),y+2.45+j*.073,a,.071,.116,j?paint:trim,T.metal,u)
    }
    for(let k=-3;k<=3;k++)n.pole(q(x+k*w*.125,deep-.103),y+2.138,.111,.071,0xffd887,T.light,6,.039)
  }else{
    const stripes=Math.floor(w/.49)
    for(let k=0;k<stripes;k++){
      const s=x+(k-stripes*.5)*.49
      n.quad(at(q(s,deep+.075),y+2.296),at(q(s+.15,deep+.075),y+2.296),
        at(q(s+.285,deep+.075),y+2.43),at(q(s+.135,deep+.075),y+2.43),trim,T.metal)
    }
  }
  for(const sign of [-1,1]){
    const dx=x+sign*(w*.5-.21)
    n.beam(at(q(dx,.137),y+1.991),at(q(dx,deep),y+2.317),.04,frame,T.metal,4)
    n.box(q(x+sign*w*.262,.588),y+2.314,Math.min(w*.32,1.368),.04,.139,chalk,T.light,u,true)
  }
  return deep+.075
}

function tyres({m,n,q,h,u,shop}){
  for(const s of [-1,1]){
    const base=q(s*.396,0),height=s===-1?5:3
    for(let i=0;i<height;i++){
      const p=add(base,u,Math.sin(i*4.87)*.023)
      m.pole(p,h+i*.192,.184,.367,0x292626,T.solid,12)
      n.pole(p,h+i*.192+.175,.021,.34,i%2?0x444443:0x3e3e3e,T.metal,12)
    }
    const b=h+height*.192
    n.pole(base,b,.012,.265,s<0?chalk:steel,T.metal,12)
    n.pole(base,b+.011,.014,.208,0x141819,T.solid,12)
  }
  n.box(q(0,.396),h+.158,1.418,.314,.067,shop.ink,T.metal,u)
  for(const s of [-1,1])n.box(q(s*.62,.343),h-.03,.062,.633,.064,steel,T.metal,u)
  mural(n,q(0,.435),u,h+.169,.582,shop.index)
}
function luggage({tile,n,q,u,h,shop}){
  for(const side of [-1,1]){
    let y=h
    for(let i=0;i<(side>0?2:3);i++){
      const w=.774-.061*i,x=.416*side+i*.047,z=(i%2)*.061
      const colour=[shop.ink,wood,0x72503b][i]
      n.box(q(x,z),y,w,.266,.546,colour,T.wood,u,true)
      n.box(q(x,z),y+.185,w+.009,.018,.552,ink,T.metal,u)
      for(const a of [-1,1]){
        n.box(q(x+a*w*.36,z),y,.046,.275,.567,0x483126,T.wood,u)
        n.box(q(x+a*w*.36,z+.289),y+.142,.047,.077,.018,brass,T.metal,u)
      }
      n.box(q(x,z+.306),y+.143,.164,.036,.06,ink,T.metal,u)
      n.panel(q(x+.137,z+.286),u,y+.069,.107,.131,chalk,T.paper,...parcelUV(tile))
      y+=.27
    }
  }
}
function crates({n,q,u,h,shop}){
  for(const side of [-1,1]){
    const base=side<0?2:1,x=side*.424
    for(let i=0;i<base;i++){
      const y=h+i*.417,z=(i%2)*.06
      n.box(q(x,z),y,.787,.389,.643,wood,T.wood,u,true)
      for(const a of [-1,1])n.box(q(x+a*.341,z),y,.071,.423,.692,0xbd915d,T.wood,u,true)
      n.box(q(x,z),y+.375,.782,.028,.636,0x62422d,T.wood,u)
      for(const j of [.044,.342])n.box(q(x,z+.334),y+j,.824,.06,.059,0xae805c,T.wood,u,true)
      mural(n,q(x,z+.325),u,y+.104,.461,shop.index)
      if(shop.index===6&&i===base-1){
        for(let k=0;k<12;k++){
          const p=q(x+(k%4-1.5)*.159,z+(Math.floor(k*.25)-1)*.173)
          const fruit=k%5===1?0xe39321:k%3===0?0xe7b339:0xd46917
          n.pole(p,y+.383,.083,.071,fruit,T.plaster,6,.086,false)
          n.pole(p,y+.466,.073,.086,fruit,T.plaster,6,.034)
        }
      }else{
        for(const a of [-1,1])n.box(q(x+a*.226,z),y+.391,.151,.021,.634,0x987249,T.wood,u)
      }
    }
  }
}
function travelBoard({n,q,u,h,shop}){
  for(const a of [-1,1]){
    n.box(q(a*.604,0),h-.07,.079,1.54,.116,shop.ink,T.metal,u)
    n.box(q(a*.604,0),h-.041,.119,.076,.668,steel,T.metal,u)
    n.beam(at(q(a*.604,0),h+.511),at(q(a*.604,-.328),h+.078),.038,ink,T.metal,4)
  }
  n.box(q(0,0),h+.428,1.419,.791,.109,shop.trim,T.wood,u,true)
  n.box(q(0,0),h+1.216,1.473,.06,.166,shop.ink,T.metal,u)
  mural(n,q(0,.058),u,h+.48,1.341,shop.index)
}
function radio({n,q,u,h,shop}){
  n.box(q(0,0),h+.046,1.37,.573,.573,wood,T.wood,u)
  n.box(q(0,0),h+.601,1.423,.058,.625,0x79523c,T.wood,u)
  for(const a of [-1,1]){
    n.box(q(a*.612,0),h-.03,.146,.166,.582,ink,T.wood,u)
    n.panel(q(a*.342,.289),u,h+.146,.616,.39,0x483320,T.louver)
  }
  n.box(q(-.245,0),h+.65,.784,.459,.383,0x582a19,T.wood,u)
  n.box(q(-.245,0),h+1.095,.704,.056,.366,0x6d3e26,T.wood,u)
  n.panel(q(-.391,.195),u,h+.713,.406,.349,brass,T.louver)
  n.panel(q(.008,.195),u,h+.888,.203,.149,0xf1ca77,T.slab)
  for(const s of [-1,1])n.beam(at(q(.008+s*.062,.19),h+.796),at(q(.008+s*.062,.223),h+.796),.043,ink,T.metal,9,.043,true)
  n.beam(at(q(-.491,-.098),h+1.145),at(q(-.547,-.163),h+1.757),.008,steel,T.metal)
  n.box(q(.411,.011),h+.648,.299,.273,.26,shop.ink,T.cloth,u)
  n.panel(q(.41,.147),u,h+.676,.25,.196,0xcbb9a3,T.wood)
}
function bicycle({n,q,u,h,shop}){
  const at2=(x,y,z=0)=>at(q(x,z),h+y)
  const line=(x,y,xx,yy,r,c,z=0)=>n.beam(at2(x,y,z),at2(xx,yy,z),r,c,T.metal,5)
  for(const cx of [-.527,.527]){
    const rim=(j,z)=>at2(cx+.317*Math.cos(j*Math.PI/9),.343+.317*Math.sin(j*Math.PI/9),z)
    for(let j=0;j<18;j++){
      n.beam(rim(j,0),rim(j+1,0),.032,0x232427,T.metal,5)
      if(!(j%2))n.beam(at2(cx,.343),rim(j,0),.007,steel,T.metal,3)
    }
    n.beam(at2(cx,.343,-.091),at2(cx,.343,.091),.034,steel,T.metal,6)
  }
  const c=scale(shop.ink,1.57)
  for(const a of [[-.527,.343,-.123,.808],[-.527,.343,-.017,.322],[-.017,.322,.342,.794],
    [-.123,.8,.342,.794],[-.017,.322,-.151,.938],[.527,.343,.297,.926]])line(...a,.027,c)
  line(.297,.926,.388,1.04,.023,steel)
  n.beam(at2(.388,1.04,-.265),at2(.388,1.04,.265),.028,ink,T.metal)
  n.box(q(-.174,0),h+.913,.233,.061,.135,0x583628,T.wood,u)
  n.beam(at2(-.015,.321,-.061),at2(-.015,.321,.094),.108,steel,T.metal,10,.108,true)
  line(-.06,.33,-.235,.011,.015,ink,.091)
}

export function display(tile,f,wall,shop,corridor){
  const {q,mid,len,flip,u}=wall
  if(len<7.16)return
  const axis=flip===1?u:[-u[0],-u[1]]
  const id=f.id+'/display-stall'
  const seat=shop.index===3
  const [width,depth,height]=seat?[1.84,.58,1.08]:[
    [1.528,.839,.979],[1.712,.61,.791],[1.731,.577,1.046],[0,0,0],[1.43,.492,1.188],[1.732,.716,.853],
    [1.721,.744,.941],[1.403,.622,1.158]
  ][shop.index]
  for(const sign of [mid>len*.5?-1:1,mid>len*.5?1:-1]){
    const x=mid+sign*3.16
    if(x<width*.5+.49||len-x<width*.5+.49||!corridor(tile,f,q,x,width+.331,depth+.864))continue
    const p=q(x,.433+depth*.5),h=tile.h(p)
    const point=basis(p,axis)
    if([-1,1].some(a=>Math.abs(tile.h(point(a*width*.5,0))-h)>.077))continue
    if(seat){
      tile.prop('bench',p,axis.map(k=>-k),h,0x986b48)
      tile.fixtures.push({id,p,y:h+.492,floor:h,type:'seat',name:'Sit on café bench',front:normal(axis),depth:.653,span:.49})
    }else{
      const draw=[tyres,luggage,bicycle,null,travelBoard,crates,crates,radio][shop.index]
      draw({tile,n:tile.near,m:tile.base,q:point,u:axis,h,shop})
      if(![2,4].includes(shop.index))tile.loot(id,p,h+height-.09,shop.type,
        ['Tyre stand','Flight luggage','','','','Mail stack','Fruit stand','Radio cabinet'][shop.index],
        null,{company:shop.index,place:shop.business,fitting:'counter'})
    }
    tile.obstacle(p,u,width,depth,h-.04,height+.04,id)
    tile.shadows.push([p,width*.89,depth*1.2,Math.atan2(u[1],u[0])])
    return
  }
}

