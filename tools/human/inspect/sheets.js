import {batchCodes,facePages,multipage,sheetPlan} from './catalogue.js'

const header=86,footer=50,gap=8,margin=20
const backdrop=(ctx,width,height)=>{
  const g=ctx.createRadialGradient(width*.55,height*.36,0,width*.5,height*.4,height*.86)
  g.addColorStop(0,'#718780');g.addColorStop(.7,'#3b5254');g.addColorStop(1,'#27373f')
  return g
}

export function percentile(data,fraction){
  if(!data.length)return null
  const sorted=data.slice().sort((a,b)=>a-b)
  return sorted[Math.max(0,Math.ceil(fraction*data.length)-1)]
}

export function summary(samples){
  const report={samples:samples.length}
  for(const id of ['fitMs','poseMs','drawMs','timeMs','triangles','calls','bytes']){
    const rows=(id==='fitMs'?samples.filter(m=>m.changed):samples).map(m=>m[id])
    report[id]={n:rows.length,median:percentile(rows,.5),p95:percentile(rows,.95),max:percentile(rows,1)}
  }
  return report
}

function layout(plan){
  const {columns,width,height,tiles}=plan
  const rows=Math.ceil(tiles.length/columns)
  return {width:margin*2+columns*(width+gap)-gap,height:header+rows*(height+footer+gap)+margin-gap}
}
export function tileAt(plan,x,y){
  const {columns,width,height}=plan
  const c=Math.floor((x-margin)/(width+gap)),r=Math.floor((y-header)/(height+footer+gap))
  if(c<0||r<0||c>=columns||(x-margin)%(width+gap)>=width||
    (y-header)%(height+footer+gap)>=height+footer)return
  return plan.tiles[r*columns+c]
}
function banner(ctx,plan){
  const {width,height}=ctx.canvas
  ctx.fillStyle='#101c21';ctx.fillRect(0,0,width,height)
  ctx.font='500 13px Mono'
  ctx.fillStyle='#edbc73'
  ctx.fillText('ELSEWHERE   /   HM08    +    '+plan.tiles.length+' SAMPLES',margin,25)
  ctx.font='400 33px Display';ctx.fillStyle='#f0eedd'
  ctx.fillText(plan.title.toUpperCase(),margin,65)
  ctx.font='500 15px Mono';ctx.textAlign='right';ctx.fillStyle='#bccbc2'
  const page=multipage(plan.id)?'    '+(plan.page+1)+' / '+facePages:''
  ctx.fillText('SOURCE #'+plan.seed+page,width-margin,62)
  ctx.textAlign='left'
}
function paint(ctx,image,plan,i,tile,stats){
  const {columns,width,height}=plan
  const x=margin+i%columns*(width+gap),y=header+Math.floor(i/columns)*(height+footer+gap)
  ctx.save()
  ctx.translate(x,y)
  ctx.fillStyle=backdrop(ctx,width,height)
  ctx.fillRect(0,0,width,height)
  ctx.drawImage(image,Math.floor((width-image.width)/2),Math.floor((height-image.height)/2))
  ctx.fillStyle='#213138';ctx.fillRect(0,height,width,footer)
  ctx.fillStyle='#f3f0df';ctx.font='600 19px Narrow'
  ctx.fillText(tile.title,11,height+20,width-22)
  ctx.font='500 12px Mono';ctx.fillStyle='#b0c8c1'
  const scale=Math.round(stats.height*100)+' cm'
  const subtitle=plan.id==='details'?tile.subtitle+' · '+stats.triangles+' tri':
    ['builds','extremes'].includes(plan.id)?[scale,tile.subtitle].filter(Boolean).join(' · '):
      tile.subtitle||'#'+tile.person.seed
  ctx.fillText(subtitle,11,height+39,width-22)
  ctx.restore()
}

// Read the central face or the area around the visible eye, clear of captions, labels and most silhouette
// changes. Take the mean absolute difference in 8-bit sRGB per channel.
function transitionProbe(ctx,plan){
  const {columns,width,height}=plan
  function face(index){
    const x=margin+index%columns*(width+gap),y=header+Math.floor(index/columns)*(height+footer+gap)
    if(plan.id==='eyes')return ctx.getImageData(x+width*.325,y+height*.485,width*.355,height*.4).data
    return ctx.getImageData(x+width*.35,y+height*.3,width*.3,height*.4).data
  }
  function distance(a,b){
    let value=0
    for(let i=0;i<a.length;i+=4)for(let k=i;k<i+3;k++)value+=Math.abs(a[k]-b[k])
    return value/(a.length*.75)
  }
  if(plan.id==='eyes'){
    const pairs=[['colour',0,3],['irisSize',4,5],['pupilSize',6,7],['gazeX',8,9],['blink',10,11]]
    return pairs.map(([axis,a,b])=>({axis,endpoints:distance(face(a),face(b))}))
  }
  return ['age','gender'].map((axis,r)=>{
    const i=r*columns
    return {axis,oneStep:distance(face(i+2),face(i+3)),endpoints:distance(face(i),face(i+5))}
  })
}

export const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
export async function contactSheet(stage,source,target,id,settings,progress){
  const start=performance.now()
  const plan=sheetPlan(id,settings)
  const generateMs=performance.now()-start
  const records=batchCodes(plan)
  Object.assign(target,layout(plan))
  const ctx=target.getContext('2d')
  banner(ctx,plan)
  const samples=[]
  const probe=document.createElement('canvas')
  probe.width=probe.height=24
  const alpha=probe.getContext('2d',{willReadFrequently:true})
  for(const [i,tile] of plan.tiles.entries()){
    // Copy the just-submitted buffer before yielding. One WebGL context,
    // one visible avatar and one sheet regardless of population size.
    const height=tile.view.nativeHeight??plan.height,width=Math.round(height*plan.width/plan.height)
    const stats=stage.draw(tile.person,tile.view,width,height,.5)
    paint(ctx,source,plan,i,tile,stats)
    // Read only the avatar before the gradient and caption are composited.
    // The review command can distinguish a blank WebGL buffer from a valid cell.
    alpha.clearRect(0,0,24,24)
    alpha.drawImage(source,0,0,24,24)
    const pixels=alpha.getImageData(0,0,24,24).data
    let covered=0
    for(let k=3;k<pixels.length;k+=4)if(pixels[k]>64)covered++
    Object.assign(records[i],{covered,heightMetres:stats.height,triangles:stats.triangles})
    samples.push(stats)
    if(i%plan.columns===plan.columns-1||i===plan.tiles.length-1){
      if(!progress(i+1,plan.tiles.length))return
      await nextFrame()
    }
  }
  return {plan,report:{id,page:plan.page,seed:plan.seed,generateMs,elapsedMs:performance.now()-start,
    ...layout(plan),pipeline:summary(samples),records,...(id==='ageing'||id==='eyes'?{transitions:transitionProbe(ctx,plan)}:{})}}
}
