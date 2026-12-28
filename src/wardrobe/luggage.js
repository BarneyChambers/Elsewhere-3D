import {Form,ring,signed,v} from '../infected-form.js'
import {onChest} from './panels.js'
import {sew,panelPoint} from './stitch.js'
import {scale} from '../geo.js'
import {toolBelt,pouchTrim,tool} from './tool-leather.js'
import {fittedHarness,trailPack,trailPacks} from './pack-fit.js'

const chest='Spine02',hip='Hips',arm='LeftForeArm',both=[-1,1]
const ink=0x24292c,rubber=0x3c4143,steel=0x969fa2,brass=0xcb9c52,bone=0xebe7d7,
  leather=0x634530,orange=0xed6b2a,lemon=0xeaee89,red=0xb93431

// Parts spanning the elbow, or a whole torso, can be too rigid to
// interpolate between joints like cloth. Give every vertex the very
// same attachment, even where an edge reaches past another joint.
export function attach(b,start,joint,secondary=joint,weight=0,backOnly=false){
  const bone=b.bone(joint,secondary,weight)
  const plane=(b.anchor.Spine.z+b.anchor.Hips.z)*.5-77*b.scale
  for(let i=start;i<b.rig.length;i+=4){
    // Back cases and tanks keep their shape in a crouch. The two
    // straps and breathing hoses still follow the front of the chest.
    if(backOnly&&b.points[i/4].z>plane)continue
    b.rig[i]=bone[0];b.rig[i+1]=bone[1];b.rig[i+2]=bone[2];b.rig[i+3]=bone[3]
  }
}

// A strap is a ribbon laid along the torso. Its cross section stays
// flat over the clavicle, where a constant-depth box would float.
function strap(b,c,w,path){
  if(b.far)return
  const edge=([x,y,z],sign)=>[x+w*sign/2,y,z]
  for(let i=1;i<path.length;i++){
    const a=path[i-1],d=path[i]
    b.patch(chest,c,[edge(a,-1),edge(a,1),edge(d,1),edge(d,-1)])
  }
}
function harness(b,c,depth=154,w=44){
  if(b.hero||b.fittedStraps&&!b.far){
    const weight=b.bone('Spine02','Spine01',.78)
    fittedHarness(b,c,w,(x,y,z,col,light)=>{
      const i=b.pin(b.fit(chest,x,y,z),weight,0,1,b.flex,b.offset)
      b.paint(col,light)
      return i
    })
    // Only the frame and cases after the straps use a rigid mount.
    b.frameStart=b.rig.length
    return
  }
  for(const s of both){
    strap(b,c,w,[[s*141,1094,-155],[s*127,1346,-176],[s*117,1441,-84],
      [s*111,1456,12],[s*115,1418,94],[s*119,1336,depth-19],[s*129,1198,depth-27],
      [s*157,1111,depth-60],[s*183,1095,0],[s*146,1077,-156]])
    if(!b.close)continue
    b.box(chest,rubber,s*123,1257,depth-21,w+9,42,15,.04,s*.23,-s*.08)
    b.box(chest,steel,s*123,1257,depth-12,w-5,11,9,.04,s*.23,-s*.08)
  }
}
function cross(b,j,x,y,z,r){
  b.box(j,bone,x,y,z,r*2.32,r*2.32,8)
  b.box(j,red,x,y,z-5,r*2,r*.65,8)
  b.box(j,red,x,y,z-5,r*.65,r*2,8)
}
function roll(b,c,y,z,w,r){
  b.tube(chest,c,[[-w,y,z],[w,y,z]],r,12)
  if(b.far)return
  for(const s of both){
    b.tube(chest,leather,[[s*w*.61-13,y,z],[s*w*.61+13,y,z]],r+4,12)
    b.tube(chest,scale(c,.66),[[s*w,y,z],[s*(w+6),y,z]],r*.61,12)
  }
}
function pouch(b,x,y,z,c,w,h,d){
  b.loft(chest,c,[[y-h,w*.88,d*.86,x,z],[y-h+17,w,d,x,z],[y,w,d,x,z]],10,.48)
  if(!b.far)b.box(chest,scale(c,.68),x,y-19,z-d,2*w,39,12)
  if(b.close)b.box(chest,ink,x,y-34,z-d-8,17,24,7)
}
// Roll-top and zipped shapes use the same frame with different
// compression and pocket placement. Front of a pack faces -Z.
function pack(b,c,w,h,d,y,n=0,collar=true){
  const z=-143-d,top=y+h,dark=scale(c,.69)
  harness(b,dark,h>380?172:149)
  b.loft(chest,c,[[y,w*.82,d*.79,0,z,dark],[y+23,w,d,0,z],[top-70,w*.99,d,0,z],
    [top-18,w*.91,d*.88,0,z],[top,w*.67,d*.72,0,z]],14,.5)
  if(collar)b.loft(chest,dark,[[top-97,w+6,d+11,0,z-5],[top-68,w+9,d+13,0,z-5],
    [top+11,w*.78,d*.89,0,z]],12,.45)
  if(!b.far){
    b.tube(chest,dark,[[-41,top-17,z],[-36,top+26,z],[34,top+26,z],[41,top-17,z]],9)
    for(const s of both){
      const x=w*.51*s
      b.box(chest,dark,x,y+h*.54,z-d-5,21,h*.66,14)
      if(b.close){
        b.box(chest,ink,x,top-118,z-d-14,31,35,12)
        b.box(chest,steel,x,top-112,z-d-20,20,9,8)
      }
    }
  }
  for(let i=0;i<n;i++)pouch(b,((i+.5)/n-.5)*w*1.78,y+h*.51,z-d,scale(c,1.11),w*.81/n,h*.42,d*.52)
}
function tank(b,c,x,z,y,r,height,band){
  const top=y+height
  b.loft(chest,c,[[y,r*.72,r*.72,x,z,rubber],[y+23,r,r,x,z,rubber],[y+52,r,r,x,z],
    [top-37,r,r,x,z],[top-12,r*.82,r*.82,x,z],[top,r*.43,r*.43,x,z]],14)
  b.box(chest,steel,x,top+12,z,39,33,39)
  if(b.far)return
  for(const t of [.26,.75])b.loft(chest,band,[[y+height*t,r+4,r+4,x,z],
    [y+height*t+32,r+4,r+4,x,z]],14,1,0)
  b.tube(chest,rubber,[[x-36,top+28,z],[x+36,top+28,z]],13)
}
function breathing(b,c,r,h,y,band,twin){
  harness(b,ink,163,53)
  b.box(chest,rubber,0,y+209,-174,twin?233:205,391,86)
  const z=-201-r
  for(const s of twin?both:[0])tank(b,c,s*(r+10),z,y,r,h,band)
  if(!b.far)b.tube(chest,ink,[[twin?r+10:0,y+h,z],[81,1513,-205],[162,1482,-134],
    [173,1403,23],[143,1364,129]],12)
}
function casework(b,c,w,h,d,y){
  harness(b,rubber,181,57)
  const z=-154-d
  b.loft(chest,c,[[y,w-23,d-17,0,z],[y+23,w,d,0,z],[y+h-34,w,d,0,z],
    [y+h,w-19,d-25,0,z]],12,.29)
  for(const s of both){
    b.box(chest,scale(c,.57),s*(w-25),y+h*.5,z-d,29,h-33,18)
    if(b.close)b.box(chest,steel,s*w,y+h*.74,z,15,71,51)
  }
}
const packs={
  daypack(b,c){
    pack(b,c,144,322,78,1055,1,false)
    b.box(chest,leather,0,1300,-302,53,53,9,0,0,.78)
  },
  fieldPack(b,c){
    pack(b,c,159,373,79,1002,2)
    roll(b,leather,1406,-224,151,53)
  },
  assaultPack(b,c){
    pack(b,c,150,414,81,984,3)
    if(!b.far)for(let i=0;i<3;i++)b.box(chest,scale(c,.66),0,1342-i*38,-315,265,21,12)
  },
  rucksack(b,c){
    pack(b,c,165,487,102,945,2)
    roll(b,scale(c,1.24),1489,-252,185,70)
    for(const s of both)pouch(b,163*s,1276,-245,c,43,221,84)
  },
  expeditionPack(b,c){
    pack(b,c,174,529,121,932,1)
    roll(b,0x688274,939,-321,221,67)
    for(const s of both)b.tube(chest,steel,[[s*146,936,-183],[s*149,1513,-182]],9)
    tank(b,steel,182,-267,1040,44,215,ink)
  },
  snowPack(b,c){
    pack(b,c,165,454,96,1000,1)
    roll(b,0x687b8c,1492,-253,182,54)
    b.tube(chest,orange,[[-160,932,-361],[149,1449,-363]],13)
    b.tube(chest,rubber,[[69,1459,-363],[148,1448,-363],[193,1373,-363]],14)
  },
  ghilliePack(b,c){
    pack(b,c,168,375,104,1009,0)
    const count=b.count(45,20,8)
    b.flex=.34
    for(let i=0;i<count;i++){
      const x=301*((i*.618)%1-.5),y=1412-((i*83)%313)
      b.patch(chest,scale(c,.64+(i*.123)%1),[[x-33,y,-347],[x+49,y,-349],[x+33,y-141,-398]])
    }
    b.flex=0
  },
  medicPack(b,c){
    pack(b,c,175,406,106,998,2)
    cross(b,chest,0,1282,-394,63)
  },
  rescuePack(b,c){
    pack(b,c,164,437,110,967,1,false)
    cross(b,chest,0,1108,-431,62)
    for(const y of [1260,1328])b.box(chest,lemon,0,y,-371,268,29,16)
  },
  scrapPack(b,c){
    pack(b,c,134,373,92,1003,2)
    b.box(chest,0x764239,41,1220,-373,251,265,15,.11,0,.19)
    b.tube(chest,steel,[[-136,914,-295],[120,1536,-315],[181,1511,-313]],18)
    b.tube(chest,leather,[[-166,1366,-344],[155,1244,-389]],15)
    if(!b.far)for(const x of [-41,12,74])b.box(chest,ink,x,1227,-389,18,104,13,.11,0,.19)
  },
  bedroll(b,c){
    harness(b,leather,174,28)
    roll(b,c,1154,-229,204,102)
    roll(b,scale(c,.77),1328,-211,166,71)
  },
  parachute(b,c){
    pack(b,c,152,463,92,960,0,false)
    for(const s of both){
      b.tube(chest,leather,[[s*129,964,-309],[-s*119,1402,-307]],18)
      strap(b,0xa58859,53,[[s*118,1395,113],[-s*94,1068,175],[-s*143,962,142]])
    }
    b.box(chest,c,0,1053,174,304,158,107)
    b.box(chest,orange,83,1084,235,71,39,18)
  },
  courierBox(b,c){
    casework(b,c,217,413,173,984)
    b.box(chest,scale(c,.65),0,1354,-322,445,43,361)
    b.box(chest,bone,0,1112,-505,393,35,12)
    for(const s of both)b.box(chest,bone,s*215,1112,-326,12,35,344)
  },
  ammoFrame(b,c){
    casework(b,c,182,431,122,983)
    for(let i=0;i<3;i++)b.box(chest,rubber,0,1033+139*i,-407,331,23,22)
    const n=b.far?3:9
    for(let i=0;i<n;i++){
      const f=i/n
      b.tube(chest,brass,[[159+48*f,1394-358*f,-299],[211+43*f,1383-355*f,-299]],15)
    }
  },
  scbaPack:(b,c)=>breathing(b,c,91,497,951,lemon,false),
  scubaTank:(b,c)=>breathing(b,c,104,598,896,ink,false),
  rebreather:(b,c)=>breathing(b,c,74,437,962,lemon,true),
  deconPack(b,c){
    casework(b,c,144,424,94,982)
    for(const s of both)tank(b,steel,s*76,-373,1027,58,363,ink)
    b.box(chest,ink,0,1132,-438,257,43,21)
  },
  eodPack(b,c){
    casework(b,c,198,469,148,925)
    b.box(chest,scale(c,.71),0,1194,-460,280,255,64)
    for(let i=-2;i<=2;i++)b.box(chest,ink,0,1197+33*i,-497,191,17,9)
    b.tube(chest,ink,[[-168,1377,-284],[-168,1577,-301]],8)
  },
  lifeSupport(b,c){
    casework(b,c,206,599,142,961)
    b.box(chest,steel,0,1081,-448,314,192,55)
    b.box(chest,c,0,1375,-470,324,301,93)
    b.box(chest,red,0,1410,-522,318,44,12)
    for(const s of both){
      b.box(chest,ink,s*115,1049,-487,51,79,25)
      b.tube(chest,s>0?red:0x4986c0,[[s*178,1092,-288],[s*234,987,-149],
        [s*221,992,86],[s*127,1067,171]],17)
    }
  },
  powerPack(b,c){
    casework(b,c,189,491,115,944)
    for(const s of both){
      tank(b,ink,124*s,-372,947,62,522,steel)
      b.box(chest,brass,s*124,1197,-434,21,91,11)
    }
    b.box(chest,rubber,0,1271,-393,115,62,34)
  },
  sashimono(b,c){
    harness(b,leather)
    b.tube(chest,leather,[[0,945,-172],[0,2174,-178],[0,2174,-489]],13)
    b.flex=.54
    for(let i=0;i<4;i++){
      const z=-191-71*i,x=23*Math.sin(i*1.26),x2=23*Math.sin((i+1)*1.26)
      b.patch(chest,c,[[x,2159,z],[x2,2159,z-71],[x2-11,1530,z-71],[x-11,1530,z]])
    }
    b.flex=0
    b.ball(chest,bone,0,1980,-337,26,82,82,12)
    b.ball(chest,ink,0,1980,-337,31,57,57,12)
  }
}

// Hang the bag diagonally against the front of the hip. Its old square
// lid crossed the forearm during pursuit, particularly on broad builds.
function shoulder(b,c,w,h,d,y,style){
  const dark=scale(c,.66),highlight=scale(c,1.24),brim=d*.345
  const purse=style==='purse',hard=style==='tackleBox'
  const x=purse?113:94,z=brim+117
  const at=(u,h,v)=>[x+.855*u+.519*v,y+h-.057*u,z-.519*u+.855*v]
  if(b.foldedId){
    // Loop the slack strap back over the bag when it is set down.
    b.tube(hip,dark,[at(-w+9,-7,-6),at(-w+27,41,-28),at(0,51,-33),
      at(w-27,42,-29),at(w-9,-7,-6)],8)
  }else if(!b.far){
    // Lay the strap on the dressed body, including the changing angle at
    // the collar. At the flank its width runs fore to aft.
    const width=purse?10:16
    const end=(s,k)=>at((w-12)*s-width*.67*s*k,-6,-5)
    const path=[
      k=>end(-1,k),
      ...[1106,1154,1197,1238,1277,1313,1345,1374,1396,1416].map(y=>
        k=>onChest(b,27-(y-1106)*.403+k*width,y,10)),
      ...[[-104,1441,78],[-109,1455,34],[-106,1456,-17],[-100,1441,-69]]
        .map(([x,y,z])=>k=>[x+k*width,y,z])
    ]
    const sample=point=>[-1,0,1].map(k=>b.add(chest,dark,...point(k),k?.84:1.1))
    const rows=path.map(sample)
    // Continue around the far side on the actual triangle grid. Gradually
    // turn the strip's cross-section vertical as it wraps under the elbow.
    const back=[[.307,1411],[.351,1360],[.408,1308],[.467,1260],[.54,1212],
      [.613,1173],[.705,1141],[.789,1118],[.873,1101],[.95,1088],[1.025,1080],[1.102,1064],[1.161,1052]]
    for(const [u,h] of back){
      const body=b.outer?.ys[0]<h?b.outer:b.base
      if(!body){
        const a=Math.PI*(u-.5)
        rows.push(sample(k=>[169*Math.sin(a)+width*k,h,-149*Math.cos(a)]))
        continue
      }
      const flat=Math.min(1,Math.max(0,(u-.42)*2))
      rows.push([-1,0,1].map(k=>panelPoint(b,body.grid,1,u+width*(.0021-.00156*flat)*k,
        h+width*k*(.5+.47*flat),dark,7)))
    }
    rows.push(sample(k=>end(1,k)))
    const along=v(),across=v()
    rows.forEach((row,i)=>{
      const a=rows[Math.max(0,i-1)],d=rows[Math.min(rows.length-1,i+1)]
      across.subVectors(b.points[row[2]],b.points[row[0]])
      row.forEach((j,k)=>{
        along.subVectors(b.points[d[k]],b.points[a[k]])
        b.normals[j].crossVectors(across,along).normalize()
      })
      if(i)b.join(rows[i-1],row,true)
    })
  }
  const start=b.rig.length
  b.flex=.12
  const contour=(Y,m,col)=>ring(b.count(16,10,6),(u,v)=>
    b.add(hip,col,...at(w*m*signed(u,hard?.31:.51),Y,brim*m*signed(v,.42)),.88+.12*v))
  const bands=[contour(-h,.81,dark),contour(-h+12,.97,c),contour(-h*.51,1,c),
    contour(-19,1.015,c),contour(1,.95,dark)]
  Form.prototype.loft.call(b,bands)
  const tab=(color,u,h,depth,width,height)=>b.patch(hip,color,
    [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,d])=>at(u+width*a*.5,h+height*d*.5,brim+depth)))
  if(style==='tote'){
    b.tube(hip,dark,[at(-42,0,brim),at(-31,73,brim),at(29,73,brim),at(44,0,brim)],7)
    b.patch(hip,leather,[at(-53,-62,brim+6),at(56,-66,brim+6),at(0,-134,brim+7)])
  }else{
    const flap=[[-1,.94,-5],[-24,.99,3],[-57,.88,6],[-68,.72,4]].map(([y,m,d])=>
      [-1,-.69,0,.69,1].map(k=>b.add(hip,y===-68?dark:c,...at(k*w*m,y+10*k*k,brim+d-8*k*k))))
    flap.forEach((row,i)=>{
      for(const [k,j] of row.entries())b.normals[j].set(.43+.055*k,.31-.154*i,.86).normalize()
      if(i)b.join(flap[i-1],row,true)
    })
    if(b.close){
      const pipe=[-1,-.71,0,.71,1].map(k=>at(k*w*.78,10*k*k-61,brim+7-8*k*k))
      b.tube(hip,highlight,pipe,1.65,4)
    }
    tab(style==='mailBag'?lemon:brass,0,-63,10,w*.51,21)
  }
  if(style==='aidBag'){
    tab(bone,0,-128,7,83,83)
    tab(red,0,-128,10,67,22)
    tab(red,0,-128,11,22,67)
  }
  if(hard)for(const s of both)tab(steel,48*s,-69,12,21,79)
  if(style==='satchel'){
    tab(leather,0,-81,12,19,115)
    b.ball(hip,brass,...at(0,-63,14),5,5,4,6)
  }
  if(b.foldedId==='routezero'){
    tab(0x293f63,0,-124,10,111,62)
    tab(brass,0,-124,12,86,47)
    b.patch(hip,ink,[at(-43,-99,14+brim),at(43,-99,14+brim),at(0,-128,14+brim)])
  }else if(b.foldedId==='skylark'){
    tab(0x308979,0,-114,9,83,72)
    tab(bone,0,-114,11,57,18)
    tab(bone,0,-114,12,18,57)
  }else if(b.foldedId==='flightbag'){
    for(const s of both)b.patch(hip,bone,[at(0,-35,brim+16),at(50*s,-18,brim+15),at(23*s,-44,brim+16)])
    tab(brass,0,-37,17,11,48)
  }
  attach(b,start,hip)
  b.flex=0
}
const bags={
  satchel:(b,c)=>shoulder(b,c,81,187,115,1004,'satchel'),
  purse:(b,c)=>shoulder(b,c,63,136,76,1067,'purse'),
  mailBag:(b,c)=>shoulder(b,c,87,236,134,963,'mailBag'),
  slingBag:(b,c)=>shoulder(b,c,74,177,106,1031,'slingBag'),
  aidBag:(b,c)=>shoulder(b,c,88,196,119,982,'aidBag'),
  tote:(b,c)=>shoulder(b,c,86,244,108,998,'tote'),
  tackleBox:(b,c)=>shoulder(b,c,106,139,148,968,'tackleBox')
}
function loop(b,j,c,x,y,z,w,h,r){
  const path=Array.from({length:13},(_,i)=>{
    const a=i*Math.PI/6
    return [x+w*Math.sin(a),y+h*Math.cos(a),z]
  })
  b.tube(j,c,path,r)
}
function climbing(b,c,alpine){
  b.loft(hip,c,[[940,207,169],[981,206,168],[1009,205,156]],16,.77,0)
  b.box(hip,ink,0,981,168,alpine?124:98,52,24)
  loop(b,hip,steel,0,958,185,35,51,9)
  for(const s of both){
    const j=s>0?'LeftUpLeg':'RightUpLeg'
    b.loft(j,ink,[[759,119,136,s*109],[801,118,139,s*107]],12,.85,0)
    b.tube(j,c,[[s*137,791,132],[s*94,894,154],[s*16,961,186]],15)
    if(b.far)continue
    loop(b,hip,alpine?orange:steel,s*133,921,133,24,53,6)
    if(alpine){
      loop(b,hip,steel,s*166,892,99,21,61,7)
      strap(b,c,36,[[s*17,991,177],[s*82,1124,178],[s*129,1338,149]])
    }else strap(b,c,43,[[s*166,978,113],[-s*115,1333,165]])
  }
}
function necklace(b,c,y,z){
  b.tube(chest,c,[[-66,1463,38],[-94,1397,135],[0,y,z],[94,1397,135],[66,1463,38]],6)
}
function shieldGrip(b){
  b.box(arm,leather,381,983,11,94,62,133)
  b.tube(arm,ink,[[376,915,21],[426,918,94],[426,1036,79],[368,1057,4]],15)
}

// On top of a coat, use the actual waist triangles for the belt,
// tongue and keepers. A fixed ellipse sinks into a heavier midlayer.
function outerBelt(b,c,grid){
  const dark=scale(c,.57),edge=scale(c,1.16)
  for(const side of [0,1])sew(b,grid,c,b.hasPack?[
    [964,0,1,4,dark],[970,0,1,8,c],[1015,0,1,8,c],[1021,0,1,5,dark]
  ]:[
    [964,0,1,4,dark],[970,0,1,8,edge],[975,0,1,8,c],
    [1010,0,1,8,c],[1015,0,1,8,edge],[1021,0,1,5,dark]
  ],side)
  sew(b,grid,scale(c,.8),[
    [973,.46,.624,10,dark],[977,.46,.639,13,edge],[1010,.46,.638,13],[1014,.46,.62,10,dark]
  ])
  for(const [rear,u] of [[0,.396],[0,.596],[1,.287],[1,.5],[1,.713]]){
    let last
    for(const [y,h,col] of [[964,4,dark],[974,13,edge],[997,14,scale(c,.74)],[1014,13,edge],[1022,4,dark]]){
      const row=[-1,0,1].map(s=>panelPoint(b,grid,rear,u+.018*s,y,col,h+(s?0:3)+(u===.596?5:0)))
      if(last)b.join(last,row,true)
      last=row
    }
  }
  // One rigid buckle, seated on the two joints beneath its centre.
  const i=panelPoint(b,grid,0,.5,993,brass,20),p=b.points[i]
  const n=b.normals[i],weight=b.rig.slice(4*i,4*i+4)
  const x=v(0,1,0).cross(n).normalize(),up=v().crossVectors(n,x)
  const point=(u,y,z,rise)=>{
    const pos=p.clone().addScaledVector(x,u).addScaledVector(up,y).addScaledVector(n,z)
    const j=b.pin(pos,weight,0,1,b.flex,b.offset)
    b.normals[j].copy(n).addScaledVector(x,u*rise).addScaledVector(up,y*rise).normalize()
    b.paint(brass,.85+.013*y+.05*z)
    b.metal(j,.45)
    return j
  }
  let last
  for(const [w,h,z,rise] of [[33,24,-6,.058],[31,23,2,.02],[26,17,2,-.02],[25,15,-5,-.05]]){
    const row=[[-w,5-h],[6-w,-h],[w-6,-h],[w,5-h],[w,h-5],[w-6,h],[6-w,h],[-w,h-5]]
      .map(([u,y])=>point(u,y,z,rise))
    if(last)b.join(last,row)
    last=row
  }
  const hook=point(-30,-3,3,0)
  b.fan([i,hook,point(5,-3,4,0),point(15,1,1,0),point(6,3,4,0),point(-30,3,3,0),hook])
}

// Turn the pocket round the hip, out of the path of a high knee. The
// mouth stays on the belt while the lower leather rides on the thigh.
function toolPouch(b,c,s){
  if(b.hero)c=scale(c,.8)
  const dark=scale(c,.66),tab=scale(c,1.21)
  const start=b.points.length
  const at=(u,y,d)=>{
    const top=Math.max(0,(y-850)/150)**2
    return [s*(212-60*top+.53*u+.848*d),y,104-32*top-.848*u+.53*d]
  }
  const row=(y,w,d,z,color=c)=>ring(b.hasPack?10:b.count(12,8,4),(u,v)=>
    b.add(hip,color,...at(s*w*signed(u,.64),y,z+d*signed(v,.64))))
  Form.prototype.loft.call(b,[
    row(832,35,21,0,dark),row(845,50,31,0),row(882,58,36,0),
    row(933,59,34,0),row(973,54,31,0,dark),row(1000,47,26,0)
  ])
  Form.prototype.loft.call(b,[
    row(882,38,10,34,dark),row(892,47,14,32,tab),row(934,49,15,31,tab),row(945,47,11,30,dark)
  ])
  if(!b.far){
    for(const u of [-28,28]){
      // A low rivet needs one shallow cap, even on close inspection.
      if(b.hero&&(!b.tucked||b.hasPack))b.tube(hip,brass,[at(u,919,39),at(u,919,48)],5)
      else b.ball(hip,brass,...at(u,919,43),5,5,5,6)
    }
    b.tube(hip,dark,[at(-21,938,36),at(-20,979,29),at(-19,1003,21)],10)
  }
  if(b.hero)pouchTrim(b,c,at)
  // Below the spine blend each point is already pinned to the hips.
  // Give the flap, rivets and bag the same falloff, up to 26% at the base.
  const thigh=b.joints[s>0?'LeftUpLeg':'RightUpLeg']
  for(let i=start;i<b.points.length;i++){
    const y=b.points[i].y*990/b.anchor.Hips.y
    if(y>=947)continue
    b.rig[4*i+1]=thigh
    b.rig[4*i+2]=(947-y)*.0023
  }
  // The pouch follows the body. Its contents only follow the socket.
  // Keep both ends of each tool on one axis with a common joint blend.
  const seat=at(-25,971,12)
  const origin=b.fit(hip,...seat)
  const tip=s>0&&!b.person?.female?187:s*167
  const up=b.fit(hip,tip,1121,192).sub(origin).normalize()
  const out=v().crossVectors(v(1,0,0),up).normalize()
  const right=v().crossVectors(up,out)
  // Angle the claw away from thick coat fronts.
  if(s<0){
    right.applyAxisAngle(up,-.57)
    out.applyAxisAngle(up,-.57)
  }
  const mount={origin,right,up,out,weights:b.skin(hip,...seat)}
  if(b.hero)return tool(b,s,mount)
  const tube=(color,points,radius,n=6)=>b.tube(hip,color,points,radius,n,mount)
  tube(s>0?steel:leather,[[0,0,0],[0,154,0]],11)
  if(s>0){
    tube(orange,[[0,85,0],[0,154,0]],18,8)
    tube(ink,[[0,141,0],[0,158,0]],19,8)
  }else{
    tube(steel,[[26,145,0],[-16,145,0],[-32,145,0],[-51,145,0]],19,8)
    tube(steel,[[2,145,0],[46,145,0],[64,129,0]],9)
  }
}
const gear={
  rescueHarness:(b,c)=>climbing(b,c,false),
  alpineHarness:(b,c)=>climbing(b,c,true),
  ropeCoil(b,c){
    const count=b.count(5,3,1)
    for(let i=0;i<count;i++)loop(b,chest,i%2?scale(c,.84):c,-129+i*7,1211+i*19,168+i*8,68,192,10)
    b.box(chest,leather,-121,1335,186,182,49,61,.12,0,-.11)
  },
  toolRig(b,c){
    if(b.hero)c=scale(c,.86)
    // A tucked shirt ends inside the waistband. Fit the belt over its
    // loops instead of sewing the lower two rows to that buried hem.
    if(b.tucked)b.loft(hip,c,[
      [969,171,119,0,0,scale(c,.6)],[974,178,130],[1012,173,131],
      [1025,168,125],[1029,161,115,0,0,scale(c,.7)]
    ],26,.95,0)
    else if(b.hero&&b.outer?.grid&&b.outer.ys?.[0]<962&&!b.underVest)outerBelt(b,c,b.outer.grid)
    else if(b.outer?.grid)for(const q of [0,1])sew(b,b.outer.grid,c,
      [[964,0,1,4,scale(c,.6)],[971,0,1,8],[1013,0,1,8],[1021,0,1,5,scale(c,.7)]],q)
    else b.loft(hip,c,[[961,192,156],[1021,189,153]],16,.8,0)
    if(b.hero&&b.tucked)toolBelt(b,c)
    for(const s of both)toolPouch(b,c,s)
  },
  badgePass(b,c){
    necklace(b,c,1295,168)
    b.box(chest,c,0,1241,167,89,115,12)
    b.box(chest,bone,0,1240,176,75,94,9)
    b.box(chest,0x3d6680,0,1262,184,45,41,6)
    b.box(chest,ink,0,1214,184,62,9,6)
  },
  bodyCam(b,c){
    b.box(chest,c,65,1295,162,61,92,63)
    b.ball(chest,steel,65,1305,194,21,21,11)
    b.ball(chest,ink,65,1305,203,13,13,7)
    b.box(chest,red,81,1262,195,11,6,6)
  },
  binoculars(b,c){
    necklace(b,ink,1191,202)
    b.flex=.27
    b.box(chest,c,0,1161,188,159,61,53)
    for(const s of both){
      b.loft(chest,c,[[1042,48,48,64*s,209],[1076,50,50,63*s,207],
        [1163,42,43,49*s,198],[1219,26,26,39*s,190]],12)
      b.loft(chest,rubber,[[1212,29,27,39*s,190],[1242,31,28,39*s,190]],10)
      b.loft(chest,steel,[[1063,51,52,63*s,209],[1078,51,52,63*s,207]],12)
    }
    b.flex=0
  },
  torch(b,c){
    b.loft(chest,c,[[1069,16,16,-107,161],[1201,20,20,-107,161],
      [1229,32,32,-107,161],[1263,33,33,-107,161]],10)
    b.box(chest,leather,-107,1145,144,63,44,88)
    b.loft(chest,lemon,[[1261,29,29,-107,161],[1270,28,28,-107,161]],10)
  },
  stethoscope(b,c){
    b.tube(chest,ink,[[-48,1434,-58],[-91,1437,15],[-109,1375,144],[-107,1221,169],
      [-74,1179,172],[-41,1211,171],[-38,1284,160]],8)
    b.tube(chest,ink,[[-48,1434,-58],[73,1444,0],[111,1381,125],[123,1238,161]],8)
    for(const s of both)b.tube(chest,c,[[123,1242,161],[119+s*36,1173,166],[119+s*29,1141,158]],5)
    b.ball(chest,c,-39,1301,164,29,29,13)
    b.ball(chest,ink,-39,1301,177,20,20,6)
  },
  compass(b,c){
    necklace(b,leather,1213,168)
    b.ball(chest,c,0,1191,171,46,46,12)
    b.ball(chest,bone,0,1191,181,38,38,7)
    b.patch(chest,red,[[-9,1191,189],[19,1219,189],[8,1188,189],[-17,1165,189]])
  },
  relic(b,c){
    necklace(b,brass,1264,184)
    loop(b,chest,c,0,1195,186,64,64,9)
    b.patch(chest,brass,[[-51,1224,186],[51,1224,186],[0,1144,186]])
    b.ball(chest,red,0,1201,185,19,19,12)
  },
  ammoBelt(b,c){
    strap(b,c,94,[[-144,1451,53],[-86,1349,164],[99,1084,186],[161,1009,131]])
    for(let i=0;i<13;i++){
      const t=i/13
      b.tube(chest,brass,[[-136+t*264,1309-t*337,189],[-51+t*264,1371-t*337,189]],12)
    }
  },
  sporran(b,c){
    b.tube(hip,steel,[[-161,973,84],[0,878,188],[161,973,84]],6)
    b.ball(hip,c,0,832,194,111,134,47)
    b.box(hip,steel,0,914,220,184,51,48)
    b.flex=.42
    for(const x of [-53,0,53])b.loft(hip,ink,[[726,24,25,x,246],[793,12,12,x,244],[848,9,9,x,242]],8)
    b.flex=0
  },
  riotShield(b,c){
    shieldGrip(b)
    b.box(arm,c,456,941,17,41,973,558,0,.35)
    b.box(arm,0x415865,481,1249,25,46,176,489,0,.35)
    for(const s of both)b.box(arm,steel,474-s*93,952,-239*s,23,907,24,0,.35)
    b.box(arm,bone,485,1077,19,26,64,419,0,.35)
    if(!b.far)for(const y of [619,699,779])b.box(arm,rubber,491,y,21,43,27,388,0,.35)
  },
  heaterShield(b,c){
    shieldGrip(b)
    b.loft(arm,steel,[[555,17,14,441,21],[742,33,209,442,22],
      [1046,34,311,439,19],[1331,31,285,439,16]],8,.35)
    b.loft(arm,c,[[613,18,15,462,21],[757,34,179,462,22],
      [1046,39,278,462,19],[1295,37,253,462,16]],8,.36)
    b.box(arm,bone,498,1005,16,21,532,76)
    b.box(arm,bone,498,1114,14,21,78,476)
  },
  roundShield(b,c){
    shieldGrip(b)
    b.tube(arm,steel,[[401,998,21],[457,998,21]],371,22)
    b.tube(arm,c,[[451,998,21],[471,998,21]],337,22)
    b.ball(arm,steel,467,998,21,89,116,116,12)
    if(!b.far)for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      b.ball(arm,brass,466,998+310*Math.sin(a),21+310*Math.cos(a),15,16,16,6)
    }
  }
}
export const luggage=Object.fromEntries(Object.entries({...packs,...bags,...gear})
  .map(([id,draw])=>[id,(b,g)=>{
    // These loads already share one mount, with flexible shoulder
    // straps. A depth cutoff would also pin part of each strap.
    if(b.hero&&trailPacks.has(id))return trailPack(b,id,g.color)
    const start=b.rig.length
    draw(b,g.color)
    if(id.endsWith('Shield'))attach(b,start,arm)
    else if(Object.hasOwn(packs,id))attach(b,b.frameStart??start,'Spine02','Spine01',.78,true)
  }]))
