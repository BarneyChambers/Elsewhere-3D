import {mix} from '../infected-form.js'
import {limit,tint} from './tailor.js'
import {panelPoint} from './stitch.js'
import {printPanel} from './fabric.js'

// Coordinates across a pattern piece and up from the sole in mm. Sample
// the panel's triangles instead of projecting accessories onto cylinders.
// Cuffs, darts and labels then keep the dye, wear and joints of that panel.
function point(b,grid,rear,u,y,rise,color,value=1){
  const i=panelPoint(b,grid,rear,u,y,color,rise)
  if(value!==1)b.paint(color,value)
  return i
}
function band(b,grid,rear,c,columns,rows,pattern=false){
  let prev
  for(const [y,u,width,lift,light,bend=0] of rows){
    const row=columns.map(t=>{
      const edge=t**4,h=y+bend*edge
      const i=point(b,grid,rear,u+width*t,h,mix(lift,1.55,edge),c,light*(1-.23*edge))
      // Use the middle of a continuous cloth swatch. Sampling past the
      // edge into the neighbouring leather trim puts a zipper on an elbow.
      if(pattern)printPanel(b,i,'jersey',.43+.174*t,.21+(h-rows[0][0])*.0011)
      return i
    })
    if(prev)b.join(prev,row,true)
    prev=row
  }
}
const flat=[-1,-.83,0,.83,1]
const cap=[-1,-.93,-.68,-.33,0,.33,.68,.93,1]

function actionPleat(b,grid,c,s){
  let prev
  // The inner fold runs into the yoke and opens towards the waist.
  // Its occlusion and the raised lip are independent of the sun angle.
  for(const y of grid.stations){
    if(y<1033||y>1322)continue
    const f=(y-1033)/289,k=f*(2-f)
    const u=.5+s*(.24-.035*Math.sin(f*3)+f*.03)
    const next=[[-.021,1.3,1],[-.008,1.7,.61],[0,2+4*k,1.08],[.015,2+k,.98],[.026,1.4,.93]]
      .map(([dx,h,v])=>point(b,grid,1,u+s*dx,y,1+(h-1)*Math.min(1,12*f),c,1+(v-1)*k))
    if(prev)b.join(prev,next,true)
    prev=next
  }
}

export function fieldBack(b,grid,c){
  const trim=tint(c,.76),dark=tint(c,.58)
  for(const s of [-1,1]){
    if(!b.hasPack)actionPleat(b,grid,c,s)
    if(b.toolRig)continue
    // Reinforced side adjusters bridge the waist dart. The square
    // end and the folded facing lie on different sides of that dart.
    const u=.5+s*.298
    band(b,grid,1,trim,cap,[
      [990,u,.11,1.6,.67],[995,u,.116,6,1.16],[1015,u,.116,6.5,1],
      [1020,u,.11,1.7,.88]
    ],true)
    band(b,grid,1,dark,flat,[
      [990,u+s*.04,.023,8,.83],[996,u+s*.04,.023,10,1.12],
      [1015,u+s*.04,.023,10,1],[1021,u+s*.04,.023,7,.63]
    ])
    band(b,grid,1,0xb69357,[-1,0,1],[
      [999,u-s*.048,.006,7,.75],[1005,u-s*.048,.012,10,1.12],[1011,u-s*.048,.006,8,.93]
    ])
  }
  if(b.hasPack)return
  // A small keeper loop captured into the yoke seam. The upper edge
  // tucks back under the collar. Don't run this across the folded neck.
  band(b,grid,1,trim,flat,[
    [1311,.5,.02,4,.48],[1317,.5,.02,8,1.11],[1330,.5,.021,15,.83],
    [1353,.5,.022,15,.91],[1369,.5,.024,6,1],[1374,.5,.024,2,.74]
  ],true)
  // A double layer of weatherproof cloth across the shoulder blades.
  // Stay inside the yoke edge and carry the seam around the back.
  let previous
  for(let k=-16;k<=16;k++){
    const t=k/16,x=Math.abs(t),u=.5+t*.37
    const base=1305+28*x**1.42
    const line=[[0,2.5,.46],[5,6,1.02],[11,6.4,.93],[15,5.6,.87],
      [19,5.3,.94],[41,4,.91],[70,3.3,1.01],[91,1.15,.83]]
    const row=line.map(([y,h,value])=>{
      const q=point(b,grid,1,u,base+y*(1-x**3*.45),mix(h,1.32,x**8),trim,value)
      printPanel(b,q,'jersey',.5+t*.36,.089+.003*y)
      return q
    })
    if(previous)b.join(previous,row,true)
    previous=row
  }
}

// A stitched, three-colour ridge and setting sun, drawn in the sleeve's
// own coordinates. It stays on the outer deltoid through the whole swing.
function trailMark(b,grid){
  const edge=0x372f26,buff=0xdebd7f,sky=0x294440
  const outline=(c,r,k)=>{
    band(b,grid,0,c,cap,[
      [1259-38*k,1,.012,r,.77],[1259-28*k,1,.11*k,r+1,1],
      [1259-19*k,1,.147*k,r+1,1],[1259+26*k,1,.147*k,r+1,.96],
      [1259+34*k,1,.106*k,r,1]
    ])
  }
  outline(edge,3,1)
  outline(buff,4.9,.91)
  outline(sky,6.6,.79)
  const at=(x,y,c,d=9)=>point(b,grid,0,1+.105*x,1259+22*y,d,c)
  const sun=Array.from({length:10},(_,k)=>{
    const a=k*Math.PI*.2
    return at(.45+Math.cos(a)*.32,.55+Math.sin(a)*.31,0xe58339)
  })
  b.fan(sun)
  let prev
  for(const [x,h] of [[-.91,-.25],[-.31,.57],[.09,.09],[.38,.31],[.91,-.26]]){
    const row=[at(x,-.48,buff),at(x,h,buff,9.5)]
    if(prev)b.join(prev,row,true)
    prev=row
  }
}

export function fieldSleeve(b,grid,c,s){
  const trim=tint(c,.74)
  // Double cloth over each elbow. The bias dart follows the forearm,
  // slightly beyond the outside seam on the rear panel.
  band(b,grid,1,trim,cap,[
    [992,.68,.138,1.7,.57,11],[998,.68,.162,4,1.07,14],
    [1012,.68,.189,5,.95,11],[1042,.7,.23,4.8,.98],
    [1066,.706,.237,4.3,1],[1087,.71,.241,4.4,1.08],
    [1110,.72,.239,5,1.02],[1141,.72,.23,5,1.04],
    [1170,.702,.225,4.8,1],[1194,.69,.2,4.5,.94,-7],
    [1203,.69,.157,4.4,1.15,-11],[1208,.69,.135,1.9,.69,-12]
  ],true)
  if(s<0)trailMark(b,grid)
}

// A storm cape opens below the hood and returns into each underarm.
// The turned hem casts a dark line, with two retroreflective tabs on
// the moving corners. Keep the vent and the toggles clear in front.
export function stormCape(b,grid,c){
  const trim=tint(c,.84)
  // A frame presses the middle of the cape flat against the back.
  // Keep the stitched edge and reflective tabs on the visible ends.
  const line=b.hasPack?[[0,1.9,.38],[.04,12,1.18],[.11,13,.96],[.38,10,1.04],[.7,6,1],[1,1.85,.96]]:
    [[0,1.9,.38],[.024,10,.56],[.049,15,1.18],[.086,13,.89],[.11,13,1.11],
      [.22,12,.95],[.38,11,1.06],[.54,8,1.04],[.7,6,1],[.86,4,.98],[1,1.85,.96]]
  let prev
  for(let k=-16;k<=16;k++){
    if(b.hasPack&&Math.abs(k)<10&&k%2)continue
    const t=k/16,u=.5+.421875*t,end=t**6
    const low=1164+39*t*t,high=1371-49*end
    const row=line.map(([f,lift,shade])=>{
      const visible=b.hasPack?limit((Math.abs(t)-.46)/.27):1
      const i=point(b,grid,1,u,mix(low,high,f),mix(1.7,mix(lift,1.7,end),visible),trim,shade)
      printPanel(b,i,'jersey',.5+.4*t,.22+.28*(1-f))
      return i
    })
    if(prev)b.join(prev,row,true)
    prev=row
  }
  for(const s of [-1,1]){
    const u=.5+s*.281
    band(b,grid,1,0x514b37,cap,[
      [1210,u,.085,14,.72],[1214,u,.092,15,1],[1244,u,.092,15,1],[1248,u,.085,13,.75]
    ])
    band(b,grid,1,0xd9d5b4,cap,[
      [1217,u,.079,17,.8],[1220,u,.083,17,1],[1241,u,.083,16,1]
    ])
  }
}

export function safetyTrim(b,grid,c){
  // Cuff facings and the short lengths of tape stay on the outer arm,
  // away from the inside of the elbow where the sleeve folds over.
  const trim=tint(c,.61)
  band(b,grid,0,trim,cap,[
    [913,1,.27,1.6,.73],[920,1,.34,4,1.1],[939,1,.34,4,1],[944,1,.31,1.8,.79]
  ],true)
  const first=b.points.length
  band(b,grid,0,0xd9d5b4,cap,[
    [1202,1,.28,1.6,.65],[1205,1,.31,4,1],[1225,1,.31,4,1],[1228,1,.28,2,.7]
  ])
  for(let i=first;i<b.points.length;i++)b.metal(i,.39)
}

export function workShirt(b,grid,c){
  // A stitched box pleat widens as it leaves the back yoke. Blend the
  // extra cloth away before the shirt reaches the tool harness.
  if(!b.hasPack)for(const s of [-1,1]){
    let prev
    for(const y of grid.stations){
      if(y<1070||y>1304)continue
      const f=(y-1070)/234
      const row=[[-.017,1,.85],[-.005,1.5,.53],[0,5.4,1.2],[.021,1.6,.96]].map(([x,lift,v])=>
        point(b,grid,1,.5+s*(.068-.027*f+x),y,1+f*lift,c,1+(v-1)*f))
      if(prev)b.join(prev,row,true)
      prev=row
    }
  }
  // Pencil and brass ferrule, caught behind the native pocket flap.
  const u=.719
  band(b,grid,0,0xcf8734,flat,[
    [1356,u,.008,1,.4],[1361,u,.01,4,1],[1389,u-.012,.01,5,1.12],[1394,u-.014,.009,4,.72]
  ])
  band(b,grid,0,0xbab3a2,flat,[
    [1383,u-.01,.011,5,.62],[1386,u-.011,.011,6,1.2],[1390,u-.012,.011,6.5,.76]
  ])
}

export function workSeat(b,grid,c,s){
  // Back patch pocket with clipped corners, topstitch and loop. The
  // waistband occupies the top 30 mm of the panel on both builds.
  const rear=tint(c,.87)
  band(b,grid,1,rear,cap,[
    [809,.34,.086,1.4,.54,10],[816,.34,.144,4,1.04,9],[836,.34,.204,5,.93,3],
    [862,.34,.211,5.5,.93],[899,.34,.204,5,.95],[924,.34,.203,5,.67],
    [928,.34,.203,7,1.17],[941,.34,.2,7,1],[945,.34,.197,2,.51]
  ],true)
  if(s<0)band(b,grid,1,0xb37346,flat,[
    [906,.495,.045,6.7,.73],[911,.495,.045,7.6,1],[924,.495,.046,7.2,.89]
  ])
  // Keep the fly on one side of the centre. Trace the diagonal pocket
  // entrances directly on the outer thigh so they flex with high steps.
  if(s>0)band(b,grid,0,rear,[-1,-.84,.11,.8,1],[
    [835,.028,.027,1.5,.65,6],[842,.04,.039,2.1,.9,5],[859,.048,.047,3.2,1.05,4],
    [881,.052,.051,4.1,1],[899,.052,.051,4,1],[938,.052,.051,3.9,1],[975,.052,.051,1.8,.9]
  ],true)
  band(b,grid,0,rear,flat,[
    [879,.726,.018,2.3,.62],[895,.678,.038,4.1,.88],[919,.593,.043,4.8,1.08],
    [940,.513,.041,4.5,1.07],[963,.447,.038,3,1.03],[972,.431,.035,1.6,.65]
  ])
}

export function fieldKnee(b,grid,c,s,hem){
  if(hem>=340||b.kneePad)return
  // Keep the reinforcement sewn to the moving surface itself. Independent
  // shells bridge the crease and disappear into the cloth when kneeling.
  for(const end of [-1,1]){
    const y=end<0?426:596
    let previous
    for(let k=-6;k<=6;k++){
      const t=k/6,u=.5+.38*t
      const h=y+end*(8*t*s-17*t**4)
      const row=[[-4,1.5,.64],[-1,3.5,1.07],[2,3,.89],[5,1.6,.93]].map(([dy,lift,light])=>{
        const q=point(b,grid,0,u,h+end*dy,lift,c,light)
        b.print(q,1381-dy,572+93*Math.abs(t))
        return q
      })
      if(previous)b.join(previous,row,true)
      previous=row
    }
  }
}
