import {portico} from './porticos.js'
import {at,clamp,random,scale} from '../geo.js'
import {T} from '../mesh.js'
import {framedPrint,lettering} from '../interior-art.js'
import {seedling} from './academic-rooms.js'
import {ring} from './pavilions.js'

const chalk=0xf4efd9,graphite=0x273536,gold=0xe0ab48
const colours=[0x2b73a5,0xe97038,0xe2b341,0x3d947b,0x955377]

// Keep the same dry spot at the working entrance when a region
// supplies a different finish and brackets for the canopy.
export function campusShade(tile,{q,len,mid,y},name,id,door){
  const w=Math.min(2*Math.min(mid,len-mid)-.48,Math.max(6.15,Math.min(13.41,name.length*.425+1.03)))
  if(w<3.1)return
  const deep=id==='emergency'?2.43:id==='botanical'?2.19:1.83
  if(door){
    door.awning={p:q(mid,deep),y:y+2.629,depth:deep,span:w,left:tile.h(q(mid-w*.5,deep)),right:tile.h(q(mid+w*.5,deep))}
  }
  return {w,deep}
}

// Buildings around school yards and clinics share a roof-edge datum.
// A campus uses a covered drop-off. A high-street practice keeps the
// original shop signs, weather awning and active entrance lamp.
export function instituteWall(tile,site,wall,name,door){
  const {q,u,flip,y,top,len,cols,front,mid,dw,dy,levels}=wall
  const m=tile.base,n=tile.near,{id,trim,campus}=site.model
  const glass=0x708f92,arts=id==='ateliers',children=id==='children'
  const practice=id==='practice'||id==='chemist'||id==='emergency'
  const step=len/cols
  const beam=(x,z,h,X,Z,H,r,c)=>n.beam(at(q(x,z),y+h),at(q(X,Z),y+H),r,c,T.metal,4)
  const fascia=campus?trim:scale(trim,1.19)
  m.box(q(len*.5,.113),top-.311,len+.149,.34,.287,fascia,T.enamel,u,true)
  if(!campus&&!front)return
  if(campus&&len>4.5){
    for(let i=1;i<cols;i++){
      const x=step*i
      if(front&&Math.abs(x-mid)<dw*.5+.41)continue
      const col=arts||children?colours[i%colours.length]:trim
      if(!arts&&!children&&i%2)continue
      const blade=id==='botanical'||arts
      m.box(q(x,blade?.244:.133),y+2.89,.136,top-y-3.06,blade?.513:.28,col,T.metal,u,true)
      if(children||id==='conservatoire')for(let j=1;j<levels;j++){
        const width=step*.49
        n.box(q(x,.117),y+j*dy+.063,width,.332,.261,col,T.enamel,u,true)
      }
    }
  }
  if(!front)return
  if(!campus){
    const level=levels>1?y+dy+.13:top+.147
    const width=Math.min(5.34,len*.77)
    const centre=clamp(mid,width/2+.04,len-width/2-.04)
    if(id==='optician'){
      const z=.39
      for(const sign of [-1,1]){
        const x=centre+sign*.437
        ring(m,q,x,z,level+.088,.385,.263,.043,gold,T.brass,12)
        n.beam(at(q(x,.02),level+.087),at(q(x,z),level+.087),.027,graphite,T.metal,4)
      }
      m.box(q(centre,z),level+.116,.189,.073,.09,gold,T.brass,u)
    }else if(id==='dental'){
      for(let i=-3;i<=3;i++){
        const x=centre+width*i/7
        m.box(q(x,.239),level-.041,width/7-.042,.161+.14*Math.cos(i*.76),.477,i%2?trim:chalk,T.porcelain,u,true)
      }
    }else if(practice){
      m.box(q(centre,.227),level-.049,width,.296,.492,trim,T.enamel,u,true)
      n.box(q(centre,.459),level+.014,width-.13,.115,.069,chalk,T.enamel,u)
    }
    return
  }
  const shade=campusShade(tile,wall,name,id,door)
  if(!shade)return
  const {w,deep}=shade
  const light=id==='botanical'||id==='children'
  const ceiling=2.889
  m.box(q(mid,deep*.5),y+ceiling,w,.188,deep,light?glass:chalk,light?T.curtain:T.precast,u,true)
  m.box(q(mid,deep),y+2.629,w+.14,.766,.173,trim,T.enamel,u,true)
  tile.label(q(mid,deep+.094),u,y+2.711,w-.157,.599,name,trim,flip,{ink:chalk})
  for(const sign of [-1,1]){
    const x=mid+sign*w*.407
    beam(x,deep-.12,3.058,x,.041,3.896,.058,graphite)
    beam(x,deep-.37,2.86,x,.056,2.86,.086,trim)
    n.box(q(x,deep*.45),y+2.843,.145,.108,deep*.78,0xffe3aa,T.light,u)
    m.box(q(mid+sign*(dw*.5+.113),.103),y,.188,ceiling,.266,trim,T.enamel,u)
  }
  portico(tile,wall,id,mid,w,deep,3.389,trim)
  if(id==='conservatoire')for(let i=0;i<21;i++){
    const x=mid+w*((i+.5)/21-.5)
    n.box(q(x,deep-.188),y+2.757,w/21-.023,.136,.359,[0,1,3,4,5].includes(i%7)?graphite:chalk,T.enamel,u,true)
  }else if(id==='observatory'){
    for(let i=0;i<12;i++)n.pole(q(mid+w*((i+.5)/12-.5),deep-.051),y+3.404,.11,.075,gold,T.brass,6)
  }else if(arts||children)
    for(let i=0;i<10;i++)m.box(q(mid+w*((i+.5)/10-.5),deep*.5),y+3.079,w*.096,.122,deep,colours[i%5],T.enamel,u,true)
}

// Small teaching kits share the pupils' existing desk tops. The aisle,
// knees and classroom doors keep their ordinary clearances.
export function teachingKit(m,id,q,u,y,index){
  const box=(x,z,h,w,d,r,c,t)=>m.box(q(x,z),y+.767+h,w,r,d,c,t,u,true)
  const post=(x,z,h,r,H,c,t,r2=r)=>m.pole(q(x,z),y+.767+h,H,r,c,t,7,r2)
  const pt=(x,z,h)=>at(q(x,z),y+.767+h)
  if(id==='observatory'){
    const az=index%2?1:-1
    post(.23,-.21,0,.096,.039,graphite,T.metal)
    post(.23,-.21,.034,.019,.142,gold,T.brass)
    const tube=t=>pt(.23+t*az,-.21-t*.38,.217+t*.35)
    m.beam(tube(-.148),tube(.179),.034,graphite,T.metal,8,.066,true)
    m.beam(tube(.165),tube(.184),.074,gold,T.brass,8,.074,true)
  }else if(id==='botanical'){
    box(.208,-.214,0,.454,.226,.033,0x936f47,T.wood)
    for(let i=0;i<3;i++){
      const x=.064+.146*i
      post(x,-.212,.029,.043,.081,0xa96444,T.solid,.059)
      post(x,-.212,.104,.042,.012,0x433b30,T.slab)
      seedling({m,pt},x,-.212,.104,.093,i)
    }
  }else if(id==='conservatoire'){
    box(.198,-.187,0,.532,.224,.054,graphite,T.enamel)
    for(let i=0;i<11;i++){
      const x=i*.044-.023
      box(x,-.171,.049,.04,.161,.018,chalk,T.enamel)
      if(![2,6,9,10].includes(i))box(x+.022,-.211,.063,.022,.092,.027,graphite,T.enamel)
    }
  }else if(id==='ateliers'){
    box(.156,-.296,.016,.331,.031,.284,chalk,T.solid)
    box(.156,-.296,0,.369,.089,.033,0x906241,T.wood)
    for(let j=0;j<3;j++){
      const h=.086+((j+index)%3)*.044
      box(.066+.09*j,-.279,.053,.083,.018,h,colours[(j+index)%5],T.enamel)
      post(.395,-.162-j*.079,.001,.035,.061,colours[(j+index)%5],T.enamel)
    }
  }
}

// Where there is room, large classrooms also get practical workstations
// between the rows of desks and the reception area.
export function schoolBench(m,id,q,u,y,index,coarse){
  const iron=0x42535b,wood=0xa8784f
  const box=(x,z,h,w,d,r,c,t)=>m.box(q(x,z),y+h,w,r,d,c,t,u,true)
  const pt=(x,z,h)=>at(q(x,z),y+h)
  const beam=(x,z,h,X,Z,H,r,c,t)=>m.beam(pt(x,z,h),pt(X,Z,H),r,c,t,6)
  if(coarse){
    // Through street windows keep the instrument silhouettes, dropping
    // the individual leaves, keys, lens rings and page markings.
    if(id==='observatory'){
      for(const s of [-1,1])m.beam(pt(0,0,1.32),pt(s*.586,-.491,.03),.052,iron,T.metal,3)
      m.beam(pt(0,0,1.32),pt(0,.531,.03),.052,iron,T.metal,3)
      m.beam(pt(-.69,-.187,1.039),pt(.744,.202,1.622),.105,chalk,T.enamel,5,.207)
    }else if(id==='ateliers'){
      for(const s of [-1,1])box(s*.425,-.189,0,.066,.071,1.873,wood,T.wood)
      box(0,-.066,1.073,1.202,.075,.741,chalk,T.solid)
    }else if(id==='botanical'){
      box(0,0,.096,2.294,1.02,.921,wood,T.wood)
      box(0,0,1.012,1.986,.696,.342,0x527336,T.solid)
      box(0,0,1.763,2.294,.271,.109,iron,T.metal)
    }else{
      box(0,-.305,0,2.16,.531,1.472,0x452e25,T.wood)
      box(0,.095,.834,2.127,.432,.153,chalk,T.enamel)
    }
    return
  }
  if(id==='botanical'){
    for(const sign of [-1,1]){
      box(sign*1.027,0,0,.11,.941,1.871,iron,T.metal)
      box(sign*1.027,0,0,.131,1.06,.086,iron,T.metal)
    }
    box(0,0,1.768,2.294,.271,.106,iron,T.metal)
    box(0,0,1.731,1.922,.169,.047,0xfff4c4,T.light)
    box(0,0,.751,2.294,1.172,.094,wood,T.wood)
    box(0,0,.156,2.292,1.067,.089,wood,T.wood)
    for(const sign of [-1,1]){
      box(sign*.476,0,.246,.798,.926,.387,0xaa7544,T.boards)
      box(sign*.476,.464,.306,.497,.022,.153,graphite,T.enamel)
      lettering(m,q(sign*.476,.48),u,y+.343,.429,.093,sign<0?'LOAM':'SEEDS')
    }
    box(0,0,.846,2.02,.864,.221,0xaf5e38,T.solid)
    box(0,0,1.067,1.925,.772,.021,0x5d4433,T.slab)
    for(let j=-3;j<=3;j++)for(const s of [-1,1]){
      const x=j*.274,z=.167*s
      seedling({m,pt},x,z,1.082,.265+.066*Math.sin(j*1.3+index),(j+3+index)%4)
    }
  }else if(id==='conservatoire'){
    box(0,-.319,.013,2.127,.429,1.378,index%3?0x4b322a:0x282528,T.wood)
    box(0,-.284,1.393,2.221,.562,.079,0x271d1c,T.siding)
    box(0,0,.731,2.164,.613,.12,0x412c26,T.wood)
    for(const sign of [-1,1]){
      box(sign*1.023,.073,.001,.121,.228,.76,0x452e25,T.wood)
      box(sign*1.029,.069,.661,.169,.273,.069,gold,T.brass)
      box(sign*1.031,.088,.061,.163,.309,.086,0x2e201a,T.wood)
      box(sign*.116,.081,.093,.063,.297,.041,gold,T.brass)
    }
    box(0,-.134,.844,2.16,.735,.109,0x241e23,T.siding)
    box(0,-.287,.952,2.15,.252,.082,iron,T.enamel)
    box(0,.034,.949,1.987,.391,.034,chalk,T.enamel)
    for(let i=1;i<43;i++){
      const x=(i-21.5)*.0462
      m.flat(q(x,.034),u,y+.985,.002,.39,graphite)
      m.panel(q(x,.232),u,y+.948,.002,.036,graphite)
      if(i%7!==3&&i%7!==0)box(x,-.043,.982,.028,.239,.04,graphite,T.enamel)
    }
    box(0,-.071,1.004,.704,.066,.379,wood,T.wood)
    box(0,-.009,1.023,.707,.167,.036,0x6d3f2f,T.wood)
    for(const sign of [-1,1]){
      box(sign*.154,-.017,1.056,.296,.03,.303,chalk,T.solid)
      for(const b of [1.121,1.247]){
        for(let j=0;j<5;j++)m.panel(q(sign*.154,.001),u,y+b+j*.011,.243,.003,iron)
        for(let j=0;j<5;j++)m.panel(q(sign*.154+(j-2)*.043,.004),u,y+b+(j*3%5)*.008,.011,.028,iron)
      }
    }
  }else if(id==='ateliers'){
    for(const sign of [-1,1]){
      box(sign*.425,-.106,.004,.066,.071,1.873,wood,T.wood)
      beam(sign*.425,-.106,1.812,sign*.425,-.483,.016,.039,wood,T.wood)
      beam(sign*.425,-.106,.203,sign*.425,.451,.046,.039,wood,T.wood)
    }
    box(0,.064,.733,1.643,.429,.083,wood,T.wood)
    for(let i=-3;i<=3;i++)m.pole(q(i*.146,.133),y+.811,.116,.063,colours[(i+3)%5],T.enamel,7)
    m.pole(q(.664,.103),y+.814,.212,.093,iron,T.enamel,8)
    for(let j=0;j<4;j++){
      const x=.658+(j-1.5)*.079,h=1.149+.081*(j%2)
      beam(.667,.11,.881,x,.108,h,.009,wood,T.wood)
      box(x,.108,h,.032,.022,.055,colours[j],T.enamel)
    }
    box(0,-.036,1.073,1.202,.075,.741,chalk,T.solid)
    box(0,-.041,1.033,1.315,.166,.062,wood,T.wood)
    framedPrint(m,q(0,.007),u,y+1.116,1.107,.657,{ink:colours[index%5],spot:colours[(index+2)%5]},
      random(index*17),index%2?'traveller':'garden')
  }else{
    for(const sign of [-1,1])beam(0,0,1.32,.586*sign,-.491,.021,.047,iron,T.metal)
    beam(0,0,1.32,0,.531,.026,.051,iron,T.metal)
    beam(-.328,-.28,.597,.328,-.28,.597,.031,gold,T.brass)
    m.pole(q(0,0),y+1.099,.189,.107,iron,T.metal,9,.141)
    const tube=t=>pt(index%2?t:-t,t*.272,1.32+t*(index%3?.406:.279))
    m.beam(tube(-.572),tube(.715),.101,chalk,T.enamel,10,.185,true)
    m.beam(tube(-.699),tube(-.572),.066,graphite,T.metal,10,.069,true)
    m.beam(tube(.621),tube(.743),.181,index%2?gold:iron,T.brass,10,.211,true)
    m.beam(tube(.743),tube(.755),.167,0x4c7794,T.glass,10,.167,true)
  }
}
