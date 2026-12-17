import {mix} from '../../Elsewhere/src/math.js'
import {M,joint,signs,black,white,rubber,iron,steel,chrome,ivory,clipped,sweep} from './mesh.js'
import {screen,greenhouse} from './glass.js'
import {seams,shell,handle,topAt,widthAt} from './skin.js'
import {head,inset,plate,rearFace} from './face.js'
import {mudguard} from './heritage.js'
import {loadBed} from './equipment.js'
import {spareWheel} from './wheels.js'
import {steering} from '../cabin.js'

export function cage(m,p){
  const {rear,front,crown,roofW,sill,top,glassW,bed,kit,hip}=p
  const buggy=p.form==='buggy',diam=buggy?.043:.035
  const steelTube=(a,b,r=diam)=>m.beam(a,b,r,rubber,M.steel,7)
  const back=bed?rear-.072:Math.max(rear+.141,hip[0]-.423)
  const base=bed?sill-.121:buggy?p.floor+.053:sill-.064
  const y=bed?p.roof+.094:top+.044
  const anchor=bed?Math.max(p.R+.216,back-.969):rear+.082
  for(const s of signs){
    const z=s*roofW
    const u=[back,y,z*.93]
    steelTube([back,base,s*glassW],u)
    steelTube(buggy?[p.axles[0]-.125,.862,s*(p.w-.434)]:[anchor,bed?sill-.073:sill-.116,s*glassW],u)
    if(!bed){
      const v=[crown,y-.013,s*roofW]
      steelTube(u,v)
      steelTube(v,[front,sill,s*glassW])
      if(buggy){
        steelTube([front,sill,s*glassW],[p.axles.at(-1)-.21,p.floor+.067,s*.538])
        steelTube(u,[front-.123,p.floor+.109,s*.64],.029)
        steelTube([back,p.floor+.097,s*.61],[front-.023,sill-.302,s*.67],.03)
      }
    }
    if(s>0){
      steelTube(u,[back,y,-z*.93])
      steelTube([back,base,s*glassW],[back,base,-s*glassW])
    }
    if(kit.spot){
      if(s>0)steelTube([crown,y,roofW],[crown,y,-roofW])
      for(const d of [.33,.69])head(m,crown+.033,y+.091,z*d,.072,M.head,0xecdaa4,iron,.112)
    }
  }
  if(p.key==='safari'||p.key==='field'&&p.design.index===1||buggy&&p.design.index===2){
    m.block((back+crown)*.5,y+.026,0,crown-back+.157,.071,roofW*2+.122,.051,0xac9566,M.fabric)
  }
}

// Deep relief pressed into a flat military door. One door travels with its
// latch and window, the other is permanently bolted to the passenger cell.
function armourDoor(m,p,s,l,r,front){
  if(r-l<.234)return
  const z=s*(p.w+.024),h=p.sill-p.floor-.141,mid=(p.sill+p.floor)*.5
  const fold=()=>{
    m.box((l+r)/2,mid,z,r-l-.058,h,.038,0xcccccc,M.paint)
    m.box((l+r)/2,mid,z+.019*s,r-l-.104,h-.062,.018,white,M.paint)
    for(const t of signs){
      const v=[l+.079,mid+t*(h*.5-.077),z+s*.036]
      const u=[r-.079,mid-t*(h*.5-.077),z+s*.036]
      m.bar(v,u,.047,.036,0xd2d2d2,M.paint)
      if(m.fine){
        m.box(r-.061,mid+t*h*.287,z+s*.057,.142,.061,.044,iron,M.steel)
        m.disk([r-.071,mid+t*h*.287,z+s*.081],.014,steel,M.steel,7,2)
      }
    }
    handle(m,{...p,w:p.w+.048},l+.134,s,p.sill-.147)
  }
  if(front)m.door(s,fold);else fold()
}
export function armour(m,p){
  const {w,R,F,front,sill,doorB,doorA,top,crown,axles,hub,arch,roof,rear:end,troopBed}=p
  const [a,b]=axles
  const half=w-.109,flat=p.design.index===1,patrol=p.design.index===3
  shell(m,p)
  greenhouse(m,{...p,wagon:false})
  rearFace(m,p)
  const back=flat?roof-.032:patrol?sill+.173:sill+.067
  const rows=[[R+.028,back,w-.169],[end+.053,roof-.028,p.roofW]]
  const profile=([x,h,d])=>[[x,sill-.028,-half],[x,h-.043,-d],[x,h,-d+.058],[x,h,d-.058],[x,h-.043,d],[x,sill-.028,half]]
  if(troopBed){
    loadBed(m,p)
    for(const s of signs){
      const z=s*(half-.147)
      m.box((R+end)*.5,sill+.041,z,end-R-.161,.055,.043,iron,M.steel)
      for(let j=1;j<=4;j++)m.box(mix(R,end,j/5),sill-.041,z,.054,.217,.067,0xb1b1b1,M.paint)
    }
  }else{
    sweep(m,rows.map(profile),0xededed,M.paint)
    m.fan(profile(rows[0]),white,M.paint)
  }
  if(flat){
    for(const s of signs){
      m.box((R+end)*.5,(sill+roof)*.5,s*(half-.021),end-R-.157,.298,.037,iron,M.steel)
      m.box((R+end)*.5,(sill+roof)*.5,s*(half+.004),end-R-.198,.217,.021,0x30383a,M.glass)
      for(let i=1;i<=3;i++)m.box(mix(R,end,i/4),roof-.147,s*(half-.097),.058,.521,.074,white,M.paint)
    }
    m.block((R+end)*.5,roof+.028,0,end-R-.118,.163,w*1.709,.042,0xc1c1c1,M.paint)
  }else if(m.near&&!troopBed){
    for(let i=0;i<5;i++){
      const t=.113+i*.178,x=mix(R+.028,end+.053,t),y=mix(back,roof,t)
      m.box(x,y+.011,0,.051,.041,w*1.486,0xc4c4c4,M.paint)
    }
  }
  const x=F+.013,y=p.nose-.172
  inset(m,x,y,0,w*1.109,.349,M.grille,black,iron,.02,.017)
  for(let i=-4;i<=4;i++)m.box(x+.027,y,w*i*.119,.039,.352,.052,white,M.paint)
  const edge=widthAt(p,F)
  for(const s of signs){
    head(m,x+.015,y,s*edge*.739,.117,M.head,0xe0d9ac,iron)
    head(m,x+.021,y+.052,s*edge*.934,.044,s===-1?M.left:M.right,0xea8833,iron)
    m.box(F-.166,p.nose-.074,s*(w-.07),.379,.163,.191,white,M.paint)
    m.box(F-.207,p.nose+.023,s*(w-.061),.112,.042,.117,0xd88031,M.amber)
    m.box(F-.228,p.floor+.183,s*w*.523,.426,.179,.113,iron,M.steel)
    m.box(R+.196,sill+.072,s*(w-.124),.217,.129,.192,white,M.paint)
    for(const v of axles){
      const h=hub+arch+.048
      const z0=w*s*.766,z1=(w+.109)*s
      const points=[[v-arch-.098,hub+.026],[v-arch+.091,h-.025],[v+arch-.121,h],[v+arch+.094,hub+.03]]
      const row=([u,t])=>[[u,t,z0],[u,t,z1],[u,t-.104,z1],[u,t-.104,z0]]
      sweep(m,points.map(row),white,M.paint,true)
      m.box(v,h+.031,s*(w-.009),.549,.094,.167,white,M.paint)
    }
    const left=Math.max(end,a+arch-.021),right=Math.min(b-arch+.038,doorA)
    if(!troopBed)armourDoor(m,p,s,left,doorB,false)
    armourDoor(m,p,s,doorB,right,true)
    m.bar([a+arch,p.floor-.004,s*w],[b-arch,p.floor-.004,s*w],.109,.106,iron,M.steel)
    if(m.near)for(const x of [front+.167,F-.22]){
      m.box(x,topAt(p,x)-.07,s*(w+.019),.039,.176,.042,iron,M.steel)
      m.box(x,topAt(p,x)-.044,s*(w+.052),.064,.082,.029,steel,M.steel)
    }
  }
  if(m.near){
    for(let i=0;i<12;i++){
      const u=mix(front+.094,F-.217,i/12)
      m.box(u,topAt(p,u)+p.camber+.018,0,.045,.021,w*.899,iron,M.grille)
    }
    const u=(end+crown)/2
    m.beam([u,roof-.042,0],[u,roof+.046,0],.419,0xd8d8d8,M.paint,14)
    m.box(u,roof+.074,0,.063,.053,.275,iron,M.steel)
    if((patrol||flat)&&!p.payload.duty){
      const t=roof+.115
      m.beam([u,t-.079,0],[u,t+.094,0],.389,0x9f9f9f,M.paint,14)
      m.beam([u,t+.094,0],[u,t+.146,0],.363,rubber,M.steel,14)
      m.beam([u,t+.146,0],[u,t+.181,0],.408,white,M.paint,14)
      for(let j=0;j<8;j++){
        const a=j*Math.PI*.25
        m.box(u+.364*Math.sin(a),t+.106,.364*Math.cos(a),.062,.117,.062,white,M.paint)
      }
    }
    m.beam([R+.126,back-.06,-half*.81],[R+.017,back+.786,-half*.831],.012,iron,M.steel,5,.006)
    const v=[front+.074,sill+.018,-w*.641]
    m.beam(v,[v[0],top+.027,v[2]],.067,iron,M.rubber,8)
    m.beam([v[0],top,v[2]],[v[0],top+.092,v[2]],.113,0x787878,M.paint,9)
  }
  if(patrol)spareWheel(m,p,R-.131,sill-.041)
  m.block(F+.017,p.floor+.141,0,.248,.193,w*1.776,.042,0xb5b5b5,M.paint)
  inset(m,F+.141,p.floor+.14,0,.571,.139,M.grille,black,iron)
  plate(m,p,F+.143,p.floor+.134,-w*.532)
}
export function buggy(m,p){
  const {w,R,F,sill,front,axles,hub,track,floor}=p
  const [rear,fore]=axles,sport=p.design.index===1
  const width=w-.346
  m.block(0,floor+.101,0,F-R-.404,.231,2*width,.091,iron,M.steel)
  m.block(0,floor+.188,0,front-p.rear+.236,.162,1.316,.103,white,M.paint)
  const prow=(x,h,d)=>[[x,hub,-d],[x,h-.104,-d],[x,h,-d+.15],[x,h,d-.15],[x,h-.104,d],[x,hub,d]]
  const ends=[[front-.219,sill-.024,width+.112],[fore,sill-.199,width],[F-.081,hub+.312,width-.138]].map(v=>prow(...v))
  sweep(m,ends,white,M.paint,true)
  m.fan(ends.at(-1),white,M.paint)
  m.block(rear,.724,0,.81,.519,width*1.987,.116,white,M.paint,.074)
  m.block(R+.276,.542,0,.419,.352,.727,.071,iron,M.grille)
  for(const s of signs){
    m.beam([rear-.189,.823,s*.257],[R-.019,.981,s*.41],.039,steel,M.steel,8)
    m.box((front+p.doorB)/2,floor+.26,s*.621,front-p.doorB+.114,.237,.076,white,M.paint)
    m.bar([p.doorB-.041,floor+.241,s*.63],[p.doorA+.021,floor+.331,s*.631],.062,.075,iron,M.steel)
    head(m,F-.181,hub+.416,s*(width-.18),.087,M.head,ivory,chrome)
    head(m,R+.116,hub+.341,s*.321,.056,M.tail,0xba2617,iron)
    for(const x of axles){
      const z=s*track
      for(const u of signs)m.bar([x+u*.338,hub-.08,s*.315],[x,hub,z],.051,.036,chrome,M.steel)
      m.beam([x,hub-.043,z*.913],[x-.214,hub+.531,z*.642],.041,0xcb3921,M.steel,7)
      if(!sport)mudguard(m,p,x,s,.339,white,M.paint,.035)
    }
    m.bar([p.rear,p.floor+.046,s*.634],[front,floor+.046,s*.634],.093,.104,rubber,M.rubber)
    m.door(s,()=>m.bar([p.doorB,floor+.561,s*.659],[p.doorA,floor+.396,s*.664],.108,.055,white,M.paint))
  }
  cage(m,p);screen(m,p)
  plate(m,p,R+.039,.439)
}
// The monocoque is open down to the bucket seat. The driver, steering
// column and wheel all use the same central mounting point.
export function formula(m,p){
  const {R,F,hip,w,axles,floor,track,hub,design}=p
  const [rear,front]=axles
  const [x,y]=hip,high=design.index===2,club=design.index===0
  const rearEdge=x-.334,screen=x+.522,lip=y+.379,deck=club?.786:1.123
  const section=(x,base,top,width)=>clipped(0,(base+top)*.5,width*2,top-base,.084).map(([u,v])=>[x,v,u])
  const behind=[
    section(R+.207,hub-.031,hub+.236,.207),
    section(rear+.097,floor+.062,lip-.104,.293),
    section(rearEdge-.197,floor+.061,lip+.066,.347),
    section(rearEdge,floor+.057,lip+.022,.414)]
  const ahead=[section(screen,floor+.057,lip,.423),
    section(mix(screen,front,.55),floor+.051,lip-.107,.277),
    section(front,high?.418:.271,high?.675:.522,high?.149:.193),
    section(F-.174,high?.371:.177,high?.516:.32,club?.213:.127)]
  sweep(m,behind,white,M.paint,true)
  sweep(m,ahead,white,M.paint,true)
  m.fan(behind[0],rubber,M.grille);m.fan(ahead.at(-1),white,M.paint)
  const a=behind.at(-1),b=ahead[0]
  for(let i=0;i<8;i++){
    if(i===4)continue
    const k=(i+1)%8
    m.quad(a[i],a[k],b[k],b[i],i===3||i===5?0xc7c7c7:white,i===3||i===5?M.secondary:M.paint)
  }
  m.fan(a,black,M.fabric);m.fan(b,black,M.steel)
  m.block(x-.136,floor+.032,0,Math.min(2.41,front-rear-.237),.064,1.43,.041,black,M.rubber)
  m.block(x,y-.137,0,.571,.174,.618,.054,0x272629,M.fabric)
  m.bar([x-.144,y-.079,0],[x-.29,lip+.091,0],.116,.453,0x2c2d31,M.fabric)
  m.block(x-.31,lip+.154,0,.167,.217,.316,.041,black,M.fabric)
  const ranges=[]
  if(m.fine){
    steering(m.solid,ranges,hip,p.model)
    for(const [a,b,u,v] of ranges)m.pivots.push([a,b,0,0,u,v,0,joint.rim])
  }
  if(club){
    for(const s of signs)m.beam([rearEdge-.068,lip-.047,s*.236],[rearEdge-.081,lip+.346,s*.149],.031,iron,M.steel)
    m.beam([rearEdge-.081,lip+.346,.149],[rearEdge-.081,lip+.346,-.149],.031,iron,M.steel)
  }else{
    const fairing=[section(rear+.02,.417,.716,.121),section(rearEdge-.325,.601,deck-.028,.195),
      section(rearEdge-.069,.611,deck+.087,.159)]
    sweep(m,fairing,white,M.paint,true)
    m.fan(fairing.at(-1),white,M.paint)
    m.beam([rearEdge-.143,deck,0],[rearEdge-.034,deck,0],.122,iron,M.steel,10,.143)
    m.disk([rearEdge-.03,deck,0],.119,black,M.grille,10)
    m.tri([rearEdge-.139,deck,.003],[rear+.017,.659,.003],[rear-.068,.981,.003],white,M.secondary)
  }
  for(const s of signs){
    const z=w*s
    const size=club?.777:1
    const end=x+.463*size
    m.block(x-.25*size,.418,z*.557,1.415*size,.429,.485,.113,white,M.paint,.066)
    inset(m,end+.011,.433,z*.551,.374,.258,M.grille,black,iron,.048,.034,.012)
    if(m.near){
      m.sideText(x-.258,.436,s*(w*.557+.247),.496*size,.257,40+p.motto,ivory)
      for(let j=0;j<6;j++)m.box(x-.715*size+j*.071,.635,z*.577,.036,.018,.326,0x292928,M.grille)
    }
    m.beam([rearEdge,lip+.021,s*.339],[screen,lip,s*.343],.029,rubber,M.rubber)
    if(!club){
      const z=s*.318
      m.beam([rearEdge-.031,lip+.246,z*.826],[x+.297,lip+.292,z],.025,iron,M.steel,7)
      m.beam([x+.297,lip+.292,z],[screen+.014,lip+.212,0],.023,iron,M.steel,7)
    }
    for(const axis of axles)for(const d of signs){
      const end=[axis,hub+d*.063,track*s]
      m.bar([axis-.341,hub+d*.145,s*.122],end,.038,.044,iron,M.steel)
      m.bar([axis+.341,hub+d*.147,s*.122],end,.034,.041,iron,M.steel)
      if(d>0)m.beam([axis,hub+.264,s*.182],end,.026,steel,M.steel)
    }
    m.box(R+.244,deck-.068,z*.694,.467,.367,.042,white,M.paint)
    m.bar([rear-.023,.461,z*.197],[R+.264,deck-.058,z*.201],.093,.071,rubber,M.steel)
    m.box(F-.243,.218,z*.867,.496,.235,.037,white,M.paint)
    m.box(F-.311,high?.329:.219,z*.103,.094,high?.244:.143,.036,iron,M.steel)
    m.beam([screen-.086,.697,s*.269],[screen,.878,s*.565],.014,iron,M.steel)
    m.block(screen,.891,s*.565,.105,.078,.159,.025,white,M.paint)
    m.box(screen-.054,.889,s*.565,.008,.058,.128,steel,M.chrome)
    m.beam([rear+.068,.541,.103*s],[R+.059,.571,.134*s],.054,steel,M.steel,8,.04)
  }
  if(!club)m.beam([screen+.014,lip+.212,0],[screen,lip-.013,0],.025,iron,M.steel)
  for(let i=0;i<(club?2:3);i++){
    m.box(R+.16+i*.117,deck+.021-i*.061,0,.146,.047,w*1.38,i===0?white:0x222526,i===0?M.secondary:M.rubber)
    m.box(F-.331+i*.093,.226-i*.044,0,.157,.038,w*1.733,i===2?white:0x232626,i===2?M.secondary:M.rubber)
  }
  m.box(R+.187,.436,0,.048,.087,.132,0xdd3122,M.tail)
}
export function bubble(m,p){
  const {R,F,w,axles,roof,sill,crown,cabEnd,roofW}=p
  shell(m,p)
  greenhouse(m,p)
  seams(m,p)
  for(const s of signs){
    for(const a of axles)mudguard(m,p,a,s,.318,white,M.paint,.073,.011)
    const z=s*(w-.281)
    m.beam([F-.403,.627,z],[F+.008,.574,z*.953],.227,white,M.paint,12,.153)
    head(m,F+.008,.571,z*.952,.115,M.head,ivory,chrome)
    head(m,R-.008,.637,z,.067,M.tail,0xb12722,chrome)
    m.box(F-.065,.352,z,.141,.082,.113,0xdf932c,s<0?M.left:M.right)
    for(let i=0;i<5;i++)m.box(R+.236+i*.057,sill-.142,s*(w+.016),.026,.164,.027,iron,M.grille)
  }
  for(const u of [R,F]){
    m.block(u,.26,0,.171,.091,w*1.911,.078,chrome,M.chrome)
    plate(m,p,u+Math.sign(u)*.073,.269)
  }
  if(p.design.index!==1)m.block((crown+cabEnd)/2,roof-.008,0,(crown-cabEnd)*.832,.042,roofW*1.609,.053,0x50382e,M.fabric)
}
