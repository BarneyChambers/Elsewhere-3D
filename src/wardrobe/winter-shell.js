import {mix,v} from '../infected-form.js'
import {limit,tint} from './tailor.js'
import {binding,drawstring,panelPoint,snap,welt} from './stitch.js'
import {printPanel} from './fabric.js'
import {facing} from './collar.js'

export const winterLayers=new Set(['parka','skiJacket','hoodie','fleece'])

// A doubled collar turns over the edge of the hood. Even the lining
// starts on the moving neckline, so the underside stays closed on a bend.
function copy(b,i,c,light){
  const j=b.pin(b.points[i].clone(),b.rig.slice(4*i,4*i+4),0,1,b.uv[2*i],b.offset)
  b.normals[j].copy(b.normals[i])
  b.paint(c,light)
  return j
}
function stand(b,front,c,rear){
  let last
  for(const [lift,bulge,brightness,tilt,x] of [
    [0,0,.84,.06,28],[.65,6,1.04,-.1,17],[.93,9,1.1,.25,5],
    [1,4,.97,.91,-1],[.94,-5,.66,.61,-8]
  ]){
    const row=front.map((i,k)=>{
      const t=k*2/(front.length-1)-1,s=Math.abs(t)
      const j=copy(b,i,c,brightness)
      const a=t*Math.PI*.5,x0=Math.sin(a),z=Math.cos(a)*(rear?-1:1)
      const n=b.normals[j].set(x0,0,z)
      const p=b.points[j].addScaledVector(n,bulge)
      p.x+=x0*lift*(4-9*lift)
      p.z+=lift*z*(rear?1:-6)
      p.y+=lift*(rear?36+13*z:36-14*z)+4*lift*t
      n.setY(tilt).normalize()
      const h=1-s
      b.print(j,1383-19*h+x,575+96*h)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
  return last
}

// The empty hood folds back on itself. Sweep its mouth through a deep
// catenary, turn the casing outward, then tuck the crown into the back.
// A loaded frame presses it into the narrow space behind the collar.
export function foldedHood(b,grid,c,inner,hooded=true){
  const [front,back]=grid.map(rows=>rows.at(-1))
  const neck=b.base.ys.indexOf(1466)
  if(neck>=0){
    const layer=inner===b.person.skin?tint(c,.58):inner
    facing(b,b.base.grid[0][neck],front,layer,true,true)
    facing(b,b.base.grid[1][neck],back,layer,false)
  }
  stand(b,front,c,false)
  const rim=stand(b,back,c,true)
  if(!hooded)return
  const top=rim.map((i,k)=>{
    const j=copy(b,i,c,.54)
    b.normals[j].set(1-2*k/(back.length-1),.47,1).normalize()
    printPanel(b,j,'jersey',.26+.48*k/(back.length-1),.14)
    return j
  })
  const rows=[],tucked=b.hasPack||b.underVest
  for(const [center,end,width,height,light,shade] of [
    [1391,1466,.433,25,.39,.8],[1380,1464,.408,48,.63,.8],
    [1372,1460,.387,67,1.17,.96],[1363,1454,.373,68,1.02,.94],
    [1357,1447,.353,62,.73,.99],[1344,1439,.345,66,1.07,1],
    [1315,1422,.32,56,1.05,.93],[1276,1395,.302,57,.97,.9],
    [1244,1370,.29,39,1,.89],[1223,1352,.276,24,.8,.72],
    [1216,1347,.265,1.5,.47,.73]
  ]){
    if(tucked&&center<1357&&center!==1216)continue
    const row=back.map((_,k)=>{
      const t=k*2/(back.length-1)-1,s=Math.abs(t),inner=1-s
      const f=1-s**2
      const y=mix(end,center,f)+9*t*f+11*inner**5
      const u=.5+t*width+.011*f
      const h=tucked?mix(1463,y,.43):y
      const dip=1-.37*inner**4+.21*Math.sin(8*t+.04*(center-1300))*f
      const lift=(tucked?.31:1)*f*dip*height
      const j=panelPoint(b,grid,1,u,h,c,1.65+lift)
      b.paint(c,light*(1-.21*inner**8)*mix(shade,1,f))
      if(center>=1357){
        // Turned edge of the hood, including the double seam around
        // the draw channel. Let it rise to the collar at either side.
        const corner=b.points[rim[t<0?0:rim.length-1]]
        b.points[j].y+=Math.max(0,corner.y-b.points[j].y)*s**3*(center-1357)/41
        b.print(j,1382-18*s+(center-1365)*.8,575+96*s)
      }else printPanel(b,j,'jersey',.49+.34*t,.16+(1391-center)*.0022)
      return j
    })
    b.join(rows.at(-1)||top,row,true)
    rows.push(row)
  }
  const side=v(),down=v()
  for(let r=0;r<rows.length;r++){
    const row=rows[r],before=rows[r-1]||top,after=rows[r+1]||row
    for(let k=0;k<row.length;k++){
      side.subVectors(b.points[row[k+1]??row[k]],b.points[row[k-1]??row[k]])
      down.subVectors(b.points[after[k]],b.points[before[k]])
      const n=b.normals[row[k]].crossVectors(side,down)
      if(n.lengthSq()<1e-8)n.set(0,0,-1)
      n.normalize()
    }
  }
  // Close the sides where the hood casing drops away from the stand.
  // These little gussets have their own outward-facing cloth grain.
  for(const k of [0,back.length-1]){
    const panel=[back[k],rim[k],...rows.slice(0,5).map(row=>row[k])]
    b.fan(panel.map((i,r)=>{
      const j=copy(b,i,c,r===0?.63:.89)
      b.normals[j].set(k?1:-1,.13,-.3).normalize()
      printPanel(b,j,'jersey',.47+r*.021,r?.2+r*.014:.29)
      return j
    }))
  }
  if(tucked)return
  let last
  for(const row of rows.slice(4)){
    const mid=(row.length-1)/2
    const seam=[-1,0,1].map(s=>{
      const j=copy(b,row[mid],c,s?.62:1.2)
      const p=b.points[j],n=b.normals[j]
      p.addScaledVector(n,s?1.4:4.1)
      p.x+=s*4.1
      return j
    })
    if(last)b.join(last,seam,true)
    last=seam
  }
}

// Both the snap strip and the zipped opening continue onto the swinging
// hem. The two lower returns never bridge the split between the legs.
function closure(b,grid,c,hole){
  const vent=895
  const placket=[[-.043,2,.47],[-.032,5,.71],[-.027,7,1.11],[.023,7,.97],
    [.029,6,1.1],[.032,3,.35],[.04,2,.71]]
  const tape=b.toolRig&&b.hasPack?placket.filter((_,k)=>k!==1&&k!==4):placket
  let last
  for(const y of grid.stations){
    if(y<vent)continue
    if(hole&&y>1150&&y<1350||b.underVest&&y>1060&&y<1340){
      last=null
      continue
    }
    const t=1-Math.abs(2*(y-vent)/(1466-vent)-1)
    const roll=b.toolRig?1-.66*limit((46-Math.abs(y-993))/15):1
    const row=tape.map(([x,h,light])=>{
      const j=panelPoint(b,grid,0,.5+x,y,c,h*roll)
      b.paint(c,light)
      b.print(j,1382-19*t+427*x,575+96*t)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
  for(const y of [924,1044,1165,1282,1404])if(!hole&&(!b.underVest||y<1050||y>1340))snap(b,grid,.5,y,8)
  ventBinding(b,grid,c)
}

// The zipped edge turns in along its own thigh. Let one side lap over
// the other when standing, leaving each side free on a long stride.
function ventBinding(b,grid,c){
  const hem=grid.stations[0],mid=(grid[0][0].length-1)/2
  for(const s of [-1,1]){
    let last
    for(const [r,y] of grid.stations.entries()){
      if(y>895)break
      const t=(895-y)/(895-hem),i=grid[0][r][mid+s]
      // Fold the binding over the eased edge. Tuck the upper corners
      // into the closed placket or daylight shows at the last fastening.
      const fold=b.hero?(1-t)*(10+33*t):0
      const width=6+t*(s<0?0:hem<700?13:4)+fold
      const row=[[width,-1,.57],[width*.77,3,1.1],[-5,2,.91]].map(([x,h,v])=>{
        const j=copy(b,i,c,v)
        b.points[j].addScaledVector(b.normals[j],h).x-=s*x
        if(s>0)b.points[j].z+=1.25
        if(b.hero&&y===895)b.points[j].y+=x*.5
        b.print(j,1382-19*t+x,575+96*t)
        return j
      })
      if(last)b.join(last,row,true)
      last=row
    }
  }
}

function hipPocket(b,grid,c,s){
  // The tool pouches press both bellows flat. Keep the turned flap
  // and central snap and let the narrower pocket use fewer darts.
  const flat=b.toolRig&&b.hasPack
  const columns=flat?[-1,-.69,0,.69,1]:[-1,-.89,-.65,-.29,0,.29,.65,.89,1]
  let last
  const cut=(y,w,rise,light,curve)=>{
    const row=columns.map(t=>{
      const edge=t**6,u=.5+s*((b.toolRig?.178:.217)+t*w*(b.toolRig?.77:1))
      const lift=mix(rise,1.8,edge)
      const height=y+curve*edge+7*t
      const j=panelPoint(b,grid,0,u,height,c,lift)
      b.uv[j*2]=.12*limit((819-height)/(819-grid.stations[0]))
      b.paint(c,light*(1-.25*edge))
      printPanel(b,j,'jersey',.49+t*.136,.14+(945-y)*.0012)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
  cut(775,.084,1.8,.54,12)
  cut(782,.103,8,1.08,13)
  cut(819,.112,11,.98,4)
  if(!flat)cut(861,.112,13,1,2)
  cut(895,.112,11,.85,0)
  cut(918,.107,3,.58,0)
  last=null
  cut(891,.106,11,.48,6)
  cut(897,.117,16,1.11,7)
  if(!flat)cut(923,.118,14,.97,1)
  cut(937,.115,10,1.11,0)
  cut(945,.112,2,.72,0)
  snap(b,grid,.5+s*(b.toolRig?.178:.217),918,16)
}

function warmer(b,grid,c,s){
  let last
  const seam=[[-.025,1,.81],[-.011,2,.46],[-.004,5,.65],[.004,8,1.15],[.026,3,.85]]
  for(const y of grid.stations){
    if(y<1113||y>1296)continue
    const t=(y-1113)/183
    const u=.5+s*(.266-t*.139)
    const row=seam.map(([x,h,v])=>{
      const j=panelPoint(b,grid,0,u+s*x,y+203*x,c,t===0||t===1?2:h)
      b.paint(c,v)
      b.print(j,1383-19*t+420*x,575+96*t)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
  last=null
  // Folded leather zip pull, caught in an oxidised brass slider.
  for(const [y,h,w,color] of [[1253,9,.007,0x473629],[1256,12,.011,0x986341],
    [1277,10,.008,0x634630],[1281,11,.011,0xcb9759],[1291,8,.008,0x88663b]]){
    const row=[-1,0,1].map(k=>{
      const j=panelPoint(b,grid,0,.5+s*(.121+.00026*(1296-y)+w*k),y,color,h+(k?0:3))
      if(y>=1281)b.metal(j,.36)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
}

function rearSeam(b,grid,c){
  let last
  for(const y of grid.stations){
    if(y<grid.stations[0]+13||y>1243||b.hasPack&&y>962)continue
    const rise=b.toolRig&&y>=962&&y<=1017?1:4
    const row=[[-.012,1.6,.92],[-.005,1.2,.58],[.001,rise,1.05],[.01,1.8,1]].map(([x,h,v])=>{
      const j=panelPoint(b,grid,1,.5+x,y,c,h)
      b.uv[j*2]=.12*limit((819-y)/(819-grid.stations[0]))
      b.paint(c,v)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
}

export function stormHem(b,grid,c){
  ventBinding(b,grid,c)
  if(!b.underVest)rearSeam(b,grid,c)
}

export function winterCuff(b,grid,c){
  const hem=grid.stations[0]
  let last
  for(const [h,w,light,rise] of [[23,.21,.67,2],[27,.24,1.03,6],[48,.24,1,6],[53,.2,.71,2]]){
    const row=[-1,-.85,-.5,0,.5,.85,1].map(t=>{
      const j=panelPoint(b,grid,0,1+t*w,hem+h,c,mix(rise,1.6,t**6))
      b.paint(c,light*(.86-.23*t**6))
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
  snap(b,grid,.882,hem+37,7)
}

// Bias-cut openings into one continuous sweatshirt pocket. Carry the
// stitches across every station, including the change of bone at the belt.
function handPocket(b,grid,c){
  const columns=b.toolRig&&b.hasPack?[-1,-.97,-.919,-.62,0,.62,.919,.97,1]:
    [-1,-.97,-.919,-.83,-.62,-.31,0,.31,.62,.83,.919,.97,1]
  let last
  for(const y of [909,914,921,934,962,998,1033,1063,1084,1101,1107,1112]){
    const t=limit((y-951)/161)
    const width=.274-t*(.21-.086*t)
    const roll=b.toolRig&&y>=962&&y<=1033?.19:1
    const h=limit(Math.min(y-909,1112-y)/13)
    const row=columns.map(x=>{
      const edge=Math.abs(x),mouth=edge>=.919
      const bulge=1.9+h*roll*(mouth?edge===1?0:9:5+6*(1-x**2))
      const j=panelPoint(b,grid,0,.5+width*x,y-6*x*x,c,bulge)
      b.paint(c,(.68+.32*h)*(edge===1?.42:edge===.97?1.09:edge===.919?.73:.96))
      printPanel(b,j,'jersey',.5+width*x,.17+(1112-y)*.00093)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
}

// Recessed zip tape with two turned edges and a pull reaching up the stand.
function zip(b,grid,c,hole){
  const tape=0x242b32,metal=0x738382
  let last
  for(const y of [...grid.stations,1482]){
    if(hole&&y>1150&&y<1350||b.underVest&&y>1060&&y<1340){
      last=null
      continue
    }
    const row=[[-.018,2,c],[-.013,5,c],[-.006,3,tape],[0,4,metal],[.006,3,tape],[.013,5,c],[.018,2,c]]
      .map(([x,h,color])=>{
        const j=panelPoint(b,grid,0,.5+x,Math.min(y,1466),color,h)
        if(y>1466)b.points[j].y+=y-1466
        b.paint(color,color===c&&h>2?1.12:.82)
        if(color===metal)b.metal(j,.33)
        return j
      })
    if(last)b.join(last,row,true)
    last=row
  }
  last=null
  for(const [y,x,w,h,col] of [[1414,.019,.008,8,tape],[1418,.018,.01,11,0x986341],
    [1441,.006,.009,10,tape],[1449,.002,.006,12,metal],[1456,0,.011,8,metal],[1464,0,.01,5,tape]]){
    const row=[-1,0,1].map(t=>{
      const j=panelPoint(b,grid,0,.5+x+t*w,y,col,h+(t?0:2))
      if(col===metal)b.metal(j,.44)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
}

function fleeceBack(b,grid,c){
  let last
  for(let k=-7;k<=7;k++){
    const t=Math.abs(k)/7,u=.5+k/16,y=1306+29*t*t
    const row=[[-5,1,.54],[-2,3,1.13],[7,2,.88]].map(([dy,h,v])=>{
      const j=panelPoint(b,grid,1,u,y+dy,c,h)
      b.paint(c,v)
      b.print(j,1383-19*t+dy,575+96*t)
      return j
    })
    if(last)b.join(last,row,true)
    last=row
  }
  for(const s of [-1,1]){
    let last
    for(const y of grid.stations){
      if(y>1306||y<930)continue
      const t=(y-930)/376,u=.5+s*(.31-.09*Math.sin(Math.PI*t))
      const row=[[-.016,1.6,.93],[-.004,2,.55],[.003,3.5,1.08],[.011,1,.91]].map(([x,h,v])=>{
        const j=panelPoint(b,grid,1,u+s*x,y,c,h)
        b.paint(c,v)
        b.print(j,1383-19*t+x*419,575+96*t)
        return j
      })
      if(last)b.join(last,row,true)
      last=row
    }
  }
}

function skiYoke(b,grid,c){
  const trim=tint(c,.62)
  for(const back of [0,1]){
    if(back&&b.hasPack)continue
    let last
    for(let k=0;k<=16;k++){
      const t=Math.abs(k-8)/8
      const y=1225+91*t**.79+back*17*(1-t)
      const row=[[0,1.1,trim],[4,2.9,0xd2d4c5],[9,3,0xe3e4d4],[11,2.5,trim],
        [22,3,trim],[30,1.1,c]].map(([h,d,col])=>panelPoint(b,grid,back,k/16,y+h,col,d))
      if(last)b.join(last,row,true)
      last=row
    }
  }
}

export function winterShell(b,grid,g,inner,hole){
  const {color:c,id}=g
  foldedHood(b,grid,c,inner,id!=='fleece')
  if(id==='hoodie'){
    binding(b,grid,tint(c,.82),grid.stations[0],39)
    if(!b.underVest){
      handPocket(b,grid,c)
      for(const s of [-1,1])drawstring(b,grid,s,tint(c,1.2),0x302b2b,0xbba37a)
    }
    return
  }
  if(id!=='parka'){
    if(!b.underVest){
      if(!hole&&id==='skiJacket')skiYoke(b,grid,c)
      if(!hole&&id==='fleece'){
        warmer(b,grid,tint(c,.83),1)
        if(!b.hasPack)fleeceBack(b,grid,c)
      }
      for(const s of [-1,1])welt(b,grid,c,s)
    }
    zip(b,grid,c,hole)
    return
  }
  closure(b,grid,c,hole)
  if(!b.underVest)rearSeam(b,grid,c)
  for(const s of [-1,1]){
    hipPocket(b,grid,c,s)
    if(!hole&&!b.underVest)warmer(b,grid,c,s)
  }
}
