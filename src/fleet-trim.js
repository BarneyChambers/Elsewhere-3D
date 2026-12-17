import {InstancedMesh,Matrix4,Vector3,Quaternion,Color,DynamicDrawUsage} from 'three'
import {Batch,T} from './mesh.js'
import {geometry} from './actors.js'
import {vehicleFit,carriers,surveyPlatform,shell} from './vehicle-surface.js'
import {bodyPoint} from './body-style.js'
import {uploadInstances} from './instance-upload.js'

// One instanced extrusion and one turned tube cover the fleet. Recipes
// are short lists of local transforms, built the first time a car is near.
// Paint is supplied by the caller, so resprays never rebuild geometry.
const iron=0x44494c,rubber=0x232529,alloy=0xb9b9b4,lens=0xffdfa4,amber=0xfc9829
const cache=new Map(),pigments=new Map()
const colours=n=>{
  if(!pigments.has(n))pigments.set(n,new Color((n>>16)/255,((n>>8)&255)/255,(n&255)/255))
  return pigments.get(n)
}
const up=new Vector3(0,1,0)
const pairs=fn=>{fn(-1);fn(1)}
const work=new Set(['trail','guard','crawl','raid'])
const track=new Set(['race','circuit','flare','sport','muscle'])
// Lower bumper, side sill and tailpipe heights in the converted bodies.
// A single ride height leaves steps and valances suspended beneath vans
// and off-road chassis. Mount the grille at the recessed lamp face too.
const fittings=[
  [.276,.259,.307],[.384,.314,.364],[.306,.29,.341],[.402,.438,.542],
  [.343,.261,.346],[.264,.225,.311],[.544,.459,.56],[.538,.545,.588],
  [.31,.283,.312],[.274,.251,.297]
]
export function trimPlan(record){
  const {number,model,shape,style,cut}=record
  if(cache.has(number))return cache.get(number)
  const plan=[]
  if(!shape)return plan
  const deck=surveyPlatform({model,variant:number}),fit=vehicleFit[model]
  const top=x=>shell(deck,x,0)
  const [front,light]=bodyPoint(shape,2.21,fit.nose[1])
  const [rear]=bodyPoint(shape,-2.215,.6)
  const [lip,sill,outlet]=fittings[model]
  const [face]=bodyPoint(shape,fit.nose[0]+.02,fit.nose[1])
  const [cx,cy]=bodyPoint(shape,carriers[model].x,carriers[model].h)
  const wide=record.tune.halfWidth
  const commercial=model===2,pickup=model===3
  let roof=false
  const box=(x,y,z,l,h,w,color,tilt=0)=>{
    const m=new Matrix4().makeRotationZ(tilt).scale(new Vector3(l,h,w)).setPosition(x,y,z)
    plan.push({m,color,roof,round:false})
  }
  const tube=(x,y,z,tx,ty,tz,r,color)=>{
    const axis=new Vector3(tx-x,ty-y,tz-z)
    const size=new Vector3(r,axis.length(),r)
    const rotation=new Quaternion().setFromUnitVectors(up,axis.normalize())
    const centre=new Vector3((x+tx)/2,(y+ty)/2,(z+tz)/2)
    plan.push({m:new Matrix4().compose(centre,rotation,size),color,roof,round:true})
  }
  const spot=(x,y,z,r,c)=>{
    tube(x-.061,y,z,x+.033,y,z,r,iron)
    tube(x+.031,y,z,x+.04,y,z,r*.83,c)
  }
  const chin=c=>{
    box(front-.092,lip,0,.216,.068+cut*.006,wide*1.65,c)
    box(front-.083,lip-.046,0,.212,.031,wide*1.68,rubber)
  }
  const grille=(w,h,c)=>{
    box(face-.039,light,0,.135,h+.033,w+.042,c)
    box(face+.025,light,0,.024,h,w,rubber)
    const n=style==='lux'?5+cut*2:2+cut%3
    for(let i=1;i<=n;i++){
      if(style==='lux')box(face+.044,light,w*(i/(n+1)-.5),.022,h,.017,alloy)
      else box(face+.043,light+h*(i/(n+1)-.5),0,.014,.016,w-.024,c)
    }
  }
  const rack=(c,lamps)=>{
    roof=true
    const length=carriers[model].length*.81
    pairs(s=>{
      pairs(k=>box(cx+k*length*.44,cy-.004,s*.482,.106,.186,.082,iron))
      tube(cx-length/2,cy+.093,s*.482,cx+length/2,cy+.093,s*.482,.033,c)
      if(lamps){
        spot(cx+length*.42,cy+.178,s*.145,.091,lens)
        spot(cx+length*.42,cy+.178,s*.39,.091,cut%2?amber:lens)
      }
      box(cx+s*length*.42,cy+.088,0,.092,.057,1.15,c)
    })
    roof=false
  }
  const steps=c=>{
    const [a,b]=fit.axle
    // The pickup has an open bed behind a short, forward cab.
    const start=pickup?.275:a+.442,end=b-.438,mid=(start+end)*.5
    pairs(s=>{
      box(mid,sill,wide*s*.929,end-start,.067,.223,rubber)
      box(mid,sill+.039,wide*s*.988,end-start-.032,.025,.115,c)
    })
  }
  const spoiler=(height,c)=>{
    const x=rear+(model===9||model===1?.54:.364)
    const y=top(x),wing=y+height
    pairs(s=>{
      box(x,wing-height*.5-.043,s*.431,.077,height+.16,.046,iron,-.175)
      if(height>.145)box(x-.028,wing,s*wide*.88,.325,.166,.037,c,.095)
    })
    box(x-.031,wing,0,.263,.053,wide*1.81,c,-.14)
    box(x-.164,wing+.024,0,.028,.051,wide*1.78,rubber)
  }

  if(work.has(style)){
    const high=style==='crawl'||style==='guard'
    const y=light+(high?.132:-.013)
    chin(iron)
    // Wraparound nudge bar, with a skid plate under the nose.
    pairs(s=>{
      const z=s*(.288+cut*.044)
      tube(front-.068,y-.39,z,front+.111,y-.32,z,.049,iron)
      tube(front+.111,y-.32,z,front+.068,y,z,.039,iron)
      tube(front+.091,y-.217,z,front-.087,y-.19,s*(wide-.046),.03,iron)
      if(high||cut%2)spot(front+.12,y-.108,s*.155,.106,cut===4?amber:lens)
    })
    tube(front+.068,y,-.324-cut*.044,front+.068,y,.324+cut*.044,.04,iron)
    box(front+.061,light*.49,0,.101,.192,.601,cut%2?alloy:rubber,-.17)
    steps(cut===1?alloy:iron)
    if(pickup){
      box(-.145,.972,0,.476,.419,1.27,iron)
      pairs(s=>{
        tube(-.027,.724,.617*s,-.06,cy+.021,.579*s,.049,iron)
        tube(-1.19,.725,.61*s,-.06,cy-.076,.579*s,.036,iron)
        spot(.041,cy+.101,.242*s,.116,lens)
      })
      tube(-.06,cy+.021,-.58,-.06,cy+.021,.58,.047,iron)
    }else if(style==='raid'||high||cut>1)rack(iron,style!=='trail'||cut%2)
    if(style==='crawl'||cut===4){
      // Raised intake, following the forward A pillar.
      tube(1.272,light-.079,-wide*.81,.893,light+.214,-wide,.051,rubber)
      tube(.893,light+.214,-wide,.48,cy+.091,-wide*.918,.049,rubber)
      box(.502,cy+.114,-wide*.918,.196,.113,.147,rubber)
    }
  }else if(track.has(style)){
    const full=style==='circuit'||style==='race',big=style==='muscle'
    steps(cut===4?'accent':'body')
    chin(full?'accent':pickup||commercial?iron:'body')
    grille(.65+cut*.054,.144+cut*.017,big?alloy:iron)
    if(!pickup&&!commercial)spoiler(full?.233+cut*.031:big?.118:.081+cut*.016,cut%2?'body':rubber)
    const x=1.483,bonnet=top(x)
    if(big){
      box(x,bonnet+.021,0,.69,.214,.537,'body',-.065)
      box(x+.338,bonnet+.034,0,.043,.097,.455,rubber,-.065)
      box(x+.36,bonnet+.061,0,.024,.013,.42,alloy)
    }else if(model!==3){
      pairs(s=>{
        for(let k=0;k<2+cut%3;k++){
          const at=x-.103+k*.106
          box(at,top(at)-.007,.371*s,.075,.086,.26,rubber,-.18)
        }
      })
    }
    pairs(s=>{
      if(full||cut===4)box(front-.107,lip+.025,wide*.8*s,.29,.091,.03,iron,-.224)
      if(s===1&&(pickup||commercial))return
      const z=.503*s
      tube(rear+.313,outlet+.068,z,rear-.018,outlet,z,.045,alloy)
      tube(rear-.016,outlet,z,rear-.024,outlet,z,.034,rubber)
      if(full)box(rear+.106,outlet,.263*s,.275,.138,.026,rubber,.21)
    })
  }else if(style==='trade'||style==='cold'||style==='haul'){
    chin(iron)
    grille(.918,.207,iron)
    steps(alloy)
    if(pickup){
      box(-.102,.954,0,.583,.435,1.344,iron)
      box(-.107,1.192,0,.62,.061,1.396,alloy)
      if(cut>=2)pairs(s=>{
        tube(-1.86,.73,s*.68,-1.86,1.216,s*.68,.032,iron)
        tube(-1.86,1.216,s*.68,-.173,1.216,s*.68,.032,iron)
      })
    }else if(style==='cold'){
      roof=true
      box(cx+.475,cy+.086,0,.813,.313,1.122,0xe1dfce)
      box(cx+.881,cy+.103,0,.029,.177,.923,rubber)
      for(let i=0;i<3;i++)box(cx+.899,cy+.052+i*.054,0,.019,.016,.934,alloy)
      roof=false
    }else if(cut>=2||style==='haul')rack(alloy,false)
    else pairs(s=>box(front-.044,light+.038,s*.376,.128,.11,.24,lens))
  }else{
    const luxury=style==='lux',economy=style==='city'
    grille(luxury?.637+cut*.047:.69-cut*.055,luxury?.295:.159,luxury?alloy:iron)
    const c=luxury?alloy:economy?rubber:'body'
    chin(c)
    pairs(s=>{
      const z=s*(.521+cut*.022)
      const fog=model===8||commercial?face:front
      if(economy||luxury&&cut===1)spot(fog-.026,light*.674,z,.069+cut*.007,lens)
      else box(fog-.058,light*.69,z,.143,.055,.241,lens)
      box(rear+(model===6?.222:.089),outlet+.061,z,.212,.068,.31,c)
    })
    if(model===8&&economy){
      roof=true
      box(cx,cy+.023,0,.256,.113,.539,iron)
      box(cx,cy+.112,0,.21,.138,.454,amber)
    }else if(luxury){
      box(front-.13,top(front-.13)+.031,0,.067,.116,.041,alloy)
      steps(alloy)
    }else if(!economy&&(model===1||model===6||model===9))rack(iron,false)
    else if(model===9||model===5||cut===4)spoiler(.071,c)
  }
  cache.set(number,plan)
  return plan
}

// Both shapes are centred at the origin. Tube axes run up local Y.
function extrusion(round){
  const m=new Batch()
  if(round)m.beam([0,-.5,0],[0,.5,0],1,0xffffff,T.metal,10,1,true)
  else{
    const ring=[[-.5,-.31],[-.414,-.5],[.414,-.5],[.5,-.31],[.5,.31],[.414,.5],[-.414,.5],[-.5,.31]]
    const at=(i,z)=>[...ring[i],z]
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      m.quad(at(i,-.5),at(j,-.5),at(j,.5),at(i,.5),0xffffff,T.metal)
      if(i>0&&i<7){
        m.tri(at(0,.5),at(i,.5),at(j,.5),0xffffff,T.metal)
        m.tri(at(0,-.5),at(j,-.5),at(i,-.5),0xffffff,T.metal)
      }
    }
  }
  return geometry(m.bake())
}
export class FleetTrim{
  constructor(view){
    this.matrix=new Matrix4()
    // Both fittings use T.metal. Share the rigid prop shader and its
    // instancing layout instead of compiling all of the building finishes.
    const mat=view.trimMat
    this.groups=[false,true].map(round=>{
      const b=new InstancedMesh(extrusion(round),mat,round?896:1152)
      b.count=0;b.frustumCulled=false
      b.setColorAt(0,colours(iron))
      b.instanceColor.setUsage(DynamicDrawUsage);b.instanceMatrix.setUsage(DynamicDrawUsage)
      b.layers.enable(1);b.layers.enable(2);b.layers.enable(5)
      view.scene.add(b)
      return b
    })
  }
  clear(){
    for(const b of this.groups)b.count=0
  }
  add(record,v,base,body,paint){
    const accent=paint?.trim??alloy
    for(const item of trimPlan(record)){
      if(item.roof&&v.rack)continue
      const b=this.groups[+item.round]
      if(b.count>=b.instanceMatrix.count)continue
      const m=this.matrix.multiplyMatrices(base,item.m),e=m.elements
      e[3]=e[7]=e[11]=0;e[15]=2
      b.setMatrixAt(b.count,m)
      b.setColorAt(b.count++,item.color==='body'?body:colours(item.color==='accent'?accent:item.color))
    }
  }
  flush(){
    for(const b of this.groups){
      b.visible=b.count>0
      if(!b.count)continue
      uploadInstances(b.instanceMatrix,b.count)
      uploadInstances(b.instanceColor,b.count)
    }
  }
}
