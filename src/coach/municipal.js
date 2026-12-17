import {mix} from '../../Elsewhere/src/math.js'
import {M,rubber,black,white,ivory,steel,iron,chrome,signs,sweep,clipped} from './mesh.js'
import {head,inset} from './face.js'

const amber=0xe4992b,safety=0xebbd48,navy=0x274764
const mid=(a,b)=>(a+b)*.5
function beacon(m,x,y,z){
  m.beam([x,y-.018,z],[x,y+.056,z],.084,iron,M.steel,8)
  m.beam([x,y+.053,z],[x,y+.187,z],.076,amber,M.amber,10,.052)
}
function chevrons(m,x,y,z,w,n){
  const d=w/n
  for(let j=0;j<n;j++){
    const lo=z-w*.5+d*j,hi=lo+d
    m.quad([x,y-.084,lo],[x,y-.084,hi],[x,y+.084,hi+.104],[x,y+.084,lo+.104],j%2?black:safety,M.matte)
  }
}

// A telescoping aerial is stowed above the cab. Sections share the same
// two mounting cradles and turntable, even on the short-wheelbase chassis.
function aerial(m,p,a,b,h,w,shutter){
  const length=b-a,x=mid(a,b),top=p.roof-.186,midline=mid(h,top),turn=a+.947
  m.block(x,midline,0,length,top-h,w*1.931,.068,white,M.paint)
  const pivot=top+.676
  for(const s of signs){
    const z=s*w
    const doors=p.design.index===1?3:5
    for(let i=0;i<doors;i++){
      const u=a+length*(i+.5)/doors
      shutter(m,u,midline,z,length/doors-.065,top-h-.244)
    }
    m.box(x,top-.067,z,length,.092,.055,ivory,M.secondary)
    m.box(x,h+.02,z,length,.086,.079,chrome,M.steel)
    m.sideText(a+length*.502,midline+.097,z+.048*s,length*.456,.194,6,0x942522)
    for(const u of [a+.104,b-.127]){
      m.box(u,h-.211,z,.193,.699,.204,steel,M.steel)
      m.box(u,h-.562,z,.286,.073,.281,iron,M.steel)
      m.box(u,h-.184,z+.11*s,.196,.293,.023,safety,M.matte)
      head(m,u===a+.104?a-.023:b+.026,top-.07,z*.911,.078,M.beacon,0xba251f,iron,.131)
    }
    m.bar([turn-.364,top,z*.49],[turn,pivot,z*.403],.123,.124,iron,M.steel)
    m.bar([turn+.614,top,z*.498],[turn,pivot,z*.403],.117,.106,white,M.paint)
    m.bar([b-.279,top,z*.494],[b-.279,pivot-.018,z*.421],.088,.069,chrome,M.steel)
  }
  m.beam([turn,top-.048,0],[turn,top+.225,0],w*.646,iron,M.steel,16,w*.582)
  m.beam([turn,top+.195,0],[turn,top+.327,0],w*.593,white,M.paint,16)
  m.beam([turn,pivot,-w*.48],[turn,pivot,w*.48],.168,white,M.paint,12)
  const first=turn-.296,tip=p.F-.092,n=m.near?Math.floor((tip-first)/.311):9
  const decks=m.fine?3:1
  for(let layer=0;layer<decks;layer++){
    const left=first+layer*.381,right=tip-.433+layer*.144,z=.461-layer*.088
    const y=pivot+.03+layer*.078
    for(const s of signs){
      const d=z*s
      m.box(mid(left,right),y,d,right-left,.062,.051,chrome,M.steel)
      m.box(mid(left,right),y+.278,d,right-left,.064,.044,chrome,M.steel)
      if(!layer||m.fine)for(let j=0;j<n;j++){
        const u=mix(left,right,j/n),v=mix(left,right,(j+1)/n)
        m.bar([u,y+(j%2?.268:.012),d],[v,y+(j%2?.012:.268),d],.034,.034,steel,M.steel)
      }
    }
    for(let j=0;j<=n;j++)m.box(mix(left,right,j/n),y,0,.038,.041,z*2,steel,M.steel)
  }
  m.block(tip-.274,pivot+.014,0,.634,.129,1.437,.064,white,M.paint)
  for(const t of [-.561,-.014]){
    m.box(tip+t,pivot+.399,0,.045,.046,1.372,chrome,M.steel)
    for(const s of signs)m.box(tip+t,pivot+.217,s*.664,.038,.369,.041,chrome,M.steel)
  }
  for(const s of signs)m.box(tip-.284,pivot+.393,s*.664,.554,.047,.037,chrome,M.steel)
  m.box(tip-.005,pivot+.296,0,.054,.194,1.379,white,M.paint)
  if(m.near)chevrons(m,tip+.024,pivot+.306,-.043,1.249,10)
}

function logs(m,p,a,b,h,w){
  const l=b-a,x=mid(a,b)
  const {pole:height,count,radius:r,bundle:high}=p.payload
  for(const s of signs){
    for(const u of [.09,.362,.669,.919]){
      const t=mix(a,b,u)
      m.box(t,h+.042,0,.128,.152,w*1.996,iron,M.steel)
      m.box(t,mid(h,height),s*(w-.019),.094,height-h,.073,white,M.paint)
      m.box(t,height-.104,s*(w-.019),.097,.126,.077,safety,M.matte)
    }
    m.box(b-.047,mid(h,height),s*w*.827,.109,height-h,.13,steel,M.steel)
  }
  for(let i=0;i<7;i++)m.box(b-.041,mix(h+.132,height,i/6),0,.117,.081,w*1.723,iron,M.steel)
  for(let j=0;j<(p.design.index===3?3:2);j++)for(let i=j*.5;i<count-j*.5;i++){
    const z=(i-(count-1)*.5)*r*2,y=h+.116+r+j*1.713*r
    const left=a+.05+((p.motto+3*i+j)%4)*.044
    const ends=[left,y,z]
    m.beam(ends,[b-.155,y,z],r,i%2?0x714933:0x68412c,M.wood,10,r*.912)
    m.disk([left-.003,y,z],r*.897,0xd4a66b,M.wood,10)
    if(m.near){
      m.disk([left-.006,y,z],r*.586,0xbc874e,M.wood,10)
      m.disk([left-.009,y+.016,z],r*.463,0xd2a670,M.wood,10)
      m.disk([left-.012,y+.016,z+.032],r*.127,0x93572f,M.wood,8)
    }
  }
  if(m.near){
    const depth=x+.1
    for(const u of [depth-.217*l,depth+.26*l]){
      for(const s of signs)m.bar([u,h,w*s],[u,high,s*(w-r*1.5)],.053,.074,0xaf5a24,M.fabric)
      m.box(u,high,0,.087,.034,w*2-3*r,0xaf5a24,M.fabric)
    }
  }
}

function rollback(m,p,a,b,h,w){
  const x=mid(a,b),l=b-a
  const hi=h+.179
  m.block(x,h+.026,0,l+.033,.114,w*1.93,.076,steel,M.tread)
  for(const s of signs){
    const z=s*(w-.017)
    m.box(x,h+.076,z,l,.165,.088,white,M.paint)
    m.box(x,h+.08,z+s*.048,l,.057,.018,safety,M.matte)
    m.box(x,h+.124,w*.63*s,l-.089,.06,.37,iron,M.tread)
    if(m.near)for(let j=0;j<13;j++)m.box(a+l*(j+.5)/13,h+.158,w*s*.63,.049,.021,.354,steel,M.steel)
    m.box(a+.127,hi+.064,w*.681*s,.242,.143,.331,amber,M.steel)
    m.bar([b-.678,h+.111,z],[b-.086,p.roof+.014,z],.069,.063,iron,M.steel)
    m.box(b-.086,mid(h,p.roof),z,.104,p.roof-h+.077,.104,white,M.paint)
    beacon(m,b-.082,p.roof+.086,z*.784)
  }
  for(let j=0;j<7;j++)m.box(b-.086,mix(h+.076,p.roof+.024,j/6),0,.041,.059,w*2,steel,M.steel)
  m.block(b-.449,hi+.082,0,.402,.313,.719,.074,iron,M.steel)
  m.beam([b-.629,hi+.081,-.304],[b-.629,hi+.081,.304],.118,chrome,M.steel,10)
  m.beam([b-.653,hi+.106,0],[x,hi+.012,0],.011,steel,M.steel,5)
  if(m.near)chevrons(m,a-.015,h+.026,-.037,w*1.838,14)
}

function stairs(m,p,a,b,h,w){
  const end=p.crown-.033,{landing:upper,rail}=p.payload
  const base=h+.021,start=a+.231,span=w*.711
  const steps=Math.ceil((upper-base)/.161),stride=(end-start)/steps
  for(let i=0;i<steps;i++){
    const x=start+stride*(i+.5),y=mix(base,upper,(i+1)/steps)
    m.box(x,y-.084,0,stride+.014,.168,span*2,ivory,M.matte)
    m.box(x-stride*.5,y-.018,0,.028,.039,span*2,amber,M.matte)
  }
  for(const s of signs){
    const z=s*span
    m.bar([start-.082,base-.111,z],[end,upper-.137,z],.266,.152,white,M.paint)
    m.bar([start-.031,base+.038,z],[end,upper+.034,z],.102,.174,navy,M.matte)
    m.bar([start-.031,base+rail,z],[end,upper+rail,z],.077,.062,chrome,M.chrome)
    if(p.design.index===2)m.bar([start-.033,base+.452,z],[end,upper+.451,z],.723,.082,white,M.paint)
    for(let i=0;i<=9;i++){
      const t=i/9,y=mix(base,upper,t)
      m.box(mix(start,end,t),y+rail*.5,z,.061,rail+.11,.067,steel,M.steel)
    }
    for(const t of [.441,.806]){
      const x=mix(a,b,t)
      m.bar([x-.32,h,s*w*.839],[x,mix(base,upper,(x-start)/(end-start)),z],.127,.111,iron,M.steel)
    }
    m.bar([end,upper+rail,z],[p.F-.026,upper+rail,z],.069,.068,chrome,M.chrome)
    m.box(p.F-.053,upper+rail*.5,z,.072,rail,.071,chrome,M.chrome)
    m.box(p.F-.131,upper+.094,z,.227,.226,.132,amber,M.matte)
    m.block(a+.49,h-.143,s*w*.864,.094,.447,.153,.041,iron,M.steel)
  }
  m.block(mid(p.F,end),upper-.087,0,p.F-end+.151,.18,w*1.664,.061,white,M.paint)
  m.block(mid(a,b),h+.182,0,(b-a)*.561,.364,w*1.203,.061,navy,M.steel)
}
function brush(m,p,a,b,h,w){
  const x=mid(a,b),l=b-a,top=p.roof+.141
  const row=(v,y,d)=>clipped(0,mid(y,h),d*2,y-h,.139).map(([z,k])=>[v,k,z])
  const rows=[row(a+.038,top-.33,w*.838),row(x-.212,top,w*.956),row(b-.073,top+.056,w*.918)]
  sweep(m,rows,white,M.paint,true)
  m.fan(rows[0],0xb1b1b1,M.paint);m.fan(rows[2],iron,M.steel)
  m.box(x,h+.144,0,l,.307,w*1.926,steel,M.steel)
  for(const s of signs){
    const z=s*(w-.116),u=b-.292
    m.block(x+.093,h+.635,z,l*.523,.491,.247,.049,iron,M.grille)
    m.bar([a+.169,top-.514,z],[x-.224,top+.064,z],.093,.096,steel,M.steel)
    m.beam([u,h+.289,z],[u,.302,z],.127,rubber,M.rubber,9)
    m.beam([u,.318,z],[u,.092,z],.197,iron,M.rubber,14,.361)
    m.beam([u,.322,z],[u,.345,z],.222,amber,M.steel,12)
    for(let i=0;i<12;i++){
      const r=i*Math.PI/6
      m.beam([u+Math.cos(r)*.18,.268,z+Math.sin(r)*.18],[u+Math.cos(r)*.398,.038,z+Math.sin(r)*.398],.033,0x363a3b,M.rubber,5,.043)
    }
    beacon(m,b-.234,top+.061,s*.676)
  }
  m.beam([x,.294,-w*.79],[x,.294,w*.79],.232,rubber,M.tread,14)
  inset(m,a+.026,top-.729,0,w*1.341,.343,M.grille,rubber,steel)
}
function plough(m,p,a,b,h,w){
  const x=mid(a,b),l=b-a,y=h+.489,F=p.F
  const c=p.design.index===2?0xed922c:white,t=c===white?M.paint:M.matte
  const tray=(x,d)=>[[x,h,-w*.603],[x,y+d,-w],[x,y+d,w],[x,h,w*.603]]
  const rows=[tray(a,.126),tray(x,.36),tray(b,.397)]
  sweep(m,rows,c,t,true);m.fan(rows[0],c,t);m.fan(rows[2],c,t)
  m.block(x,y+.246,0,l*.894,.281,w*1.668,.119,0xc5b48b,M.matte)
  for(const s of signs){
    m.bar([a,y+.137,s*w],[b,y+.417,s*w],.069,.091,steel,M.steel)
    for(let j=0;j<5;j++){
      const u=mix(a+.161,b-.157,j/4)
      m.bar([u,h,s*w*.627],[u,y+.169+j*.076,s*w],.089,.114,steel,M.steel)
    }
    const z=s*w
    m.bar([F-1.368,.516,z*.404],[F-.366,.378,z*.661],.137,.098,iron,M.steel)
    m.bar([F-1.118,.689,z*.518],[F-.393,.711,z*.668],.073,.079,chrome,M.chrome)
  }
  const fold=p.design.index===1
  const point=(u,v,offset=0)=>[F-.271-(fold?.29*Math.abs(u):.164*u)-Math.sin(Math.PI*v)*.17+offset,
    .143+.923*v+.041*Math.abs(u),w*u]
  for(let i=0;i<6;i++){
    const u=i/3-1,k=(i+1)/3-1
    for(let j=0;j<6;j++){
      const v=j/6,b=(j+1)/6
      m.quad(point(u,v),point(k,v),point(k,b),point(u,b),j===0?iron:0xe69a29,j===0?M.steel:M.matte)
    }
    m.bar(point(u,1),point(k,1),.065,.087,rubber,M.rubber)
    m.bar(point(u,0),point(k,0),.066,.128,steel,M.steel)
  }
  for(const s of signs){
    const mount=point(.968*s,1)
    m.beam(mount,[mount[0],mount[1]+.512,mount[2]],.017,0xe05026,M.matte)
    m.beam([mount[0],mount[1]+.512,mount[2]],[mount[0],mount[1]+.614,mount[2]],.019,ivory,M.matte)
  }
}
export const municipal={ladder:aerial,logs,carrier:rollback,airport:stairs,sweeper:brush,plough}
