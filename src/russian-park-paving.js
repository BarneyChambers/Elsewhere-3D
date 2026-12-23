import {sub,TAU} from './geo.js'

// Work in fractions of the surveyed clearance. The approach from the first
// avenue sees the picture upright, even on an oblique street grid.
function instrument({poly,dot,cream,teal,rust,ink}){
  for(const s of [-1,1]){
    const arm=(col,ps)=>poly(col,ps.map(([x,z])=>[s*x,z]))
    arm(teal,[[.126,.453],[.374,.269],[.482,.074],[.459,-.179],[.374,-.358],
      [.525,-.529],[.362,-.608],[.202,-.456],[.343,-.114],[.333,.068],[.212,.245],[0,.387]])
    arm(ink,[[.054,.45],[.328,.225],[.392,-.051],[.281,-.344],[.343,-.114],[.333,.068],[.212,.245],[0,.387]])
    dot(.366*s,-.493,.107,rust)
    dot(.366*s,-.493,.047,cream)
  }
  for(let i=-2;i<=2;i++){
    const x=i*.088
    poly(rust,[[x-.018,-.333],[x+.018,-.333],[x+.018,.362],[x-.018,.362]])
  }
  poly(ink,[[-.359,-.392],[.359,-.392],[.359,-.322],[-.359,-.322]])
  poly(teal,[[-.274,.264],[.274,.264],[.129,.477],[.358,.604],[-.358,.604],[-.129,.477]])
  dot(0,.342,.071,rust)
}

function flight({poly,dot,cream,teal,rust,ink}){
  const arc=(r,i)=>{
    const a=i*TAU/40,x=Math.cos(a)*r,z=Math.sin(a)*r*.396
    return [.889*x+.458*z,-.458*x+.889*z]
  }
  for(let i=0;i<40;i++)poly(rust,[arc(.813,i),arc(.813,i+1),arc(.743,i+1),arc(.743,i)])
  for(const [x,z,s] of [[-.403,-.323,.119],[.546,.222,.073],[-.531,.459,.071],[.228,-.562,.062]]){
    poly(cream,[[x-s,z],[x-.22*s,z-.22*s],[x,z-s],[x+.22*s,z-.22*s],
      [x+s,z],[x+.22*s,z+.22*s],[x,z+s],[x-.22*s,z+.22*s]])
  }
  const rocket=(c,ps)=>poly(c,ps.map(([x,z])=>[.85*x-.527*z,.527*x+.85*z]))
  rocket(rust,[[-.087,.32],[.087,.32],[0,.826]])
  rocket(cream,[[-.032,.327],[.032,.327],[0,.574]])
  for(const s of [-1,1])rocket(rust,[[0,-.148],[s*.246,.152],[s*.274,.403],[s*.089,.261],[0,.248]])
  rocket(cream,[[0,-.796],[.148,-.329],[.111,.287],[-.111,.287],[-.148,-.329]])
  rocket(rust,[[0,-.796],[.093,-.504],[-.093,-.504]])
  dot(.122,-.197,.102,teal)
  dot(.122,-.197,.061,ink)
}

// Paired leaves and berries echo painted rowan clusters on turned wood.
function rowan({poly,dot,teal,rust,ink,cream}){
  poly(ink,[[-.547,-.483],[.076,-.195],[.31,.133],[.234,.144],[.003,-.127],[-.59,-.421]])
  const leaf=(x,z,a,len,w)=>{
    const p=(u,v)=>[x+len*Math.cos(a)*u-w*Math.sin(a)*v,z+len*Math.sin(a)*u+w*Math.cos(a)*v]
    poly(teal,[p(0,0),p(.38,1),p(.81,.77),p(1,0),p(.646,-1),p(.207,-.76)])
    poly(cream,[p(.058,0),p(.504,.14),p(.897,0),p(.481,-.149)])
  }
  for(let i=0;i<3;i++){
    leaf(-.402+i*.193,-.36+i*.087,-1.39+i*.29,.362+i*.049,.081+i*.016)
    leaf(-.398+i*.194,-.361+i*.089,2.398-i*.073,.423+i*.063,.091+i*.009)
  }
  leaf(.197,.039,-.633,.596,.169)
  for(const [i,j] of [[0,0],[-1,0],[1,0],[2,0],[-1.5,1],[-.5,1],[.5,1],[1.5,1],[-1,2],[0,2],[1,2],[0,3]]){
    const x=.169+i*.184,z=.146+j*.167
    dot(x,z,.09,rust)
    dot(x-.029,z-.029,.019,cream)
  }
}

const pictures=[instrument,flight,rowan]
export function russianPaving(ctx,{theme,hub,shelter},origin,colour,paving){
  const ink=colour(paving,107,156),cream=colour(paving,250,-35)
  const teal=colour(paving,195,239),rust=colour(paving,209,-246)
  if(shelter){
    ctx.save()
    ctx.translate(...sub(shelter.p,origin))
    for(const [r,c] of [[1.74,ink],[1.601,cream],[1.504,teal],[1.408,colour(paving,193)]]){
      ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fillStyle=c;ctx.fill()
    }
    ctx.restore()
  }
  if(!hub)return
  const {p,u,r}=hub,kind=theme%3
  ctx.save()
  ctx.translate(...sub(p,origin))
  ctx.rotate(Math.atan2(u[1],u[0])-Math.PI*.5)
  const dot=(x,z,d,c)=>{
    ctx.fillStyle=c
    ctx.beginPath();ctx.arc(x*r,z*r,d*r,0,TAU);ctx.fill()
  }
  const poly=(c,points)=>{
    ctx.fillStyle=c
    ctx.beginPath()
    ctx.moveTo(points[0][0]*r,points[0][1]*r)
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0]*r,points[i][1]*r)
    ctx.fill()
  }
  dot(0,0,1,ink)
  dot(0,0,.971,kind===1?teal:rust)
  dot(0,0,.907,cream)
  dot(0,0,.88,kind===1?ink:cream)
  for(let i=0;i<32;i++){
    poly(cream,[[.911,0],[.936,-.042],[.962,0],[.936,.042]])
    ctx.rotate(TAU/32)
  }
  pictures[kind]({poly,dot,cream,teal,rust,ink})
  ctx.restore()
}
