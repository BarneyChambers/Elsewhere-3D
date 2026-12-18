import {add,dist,hash,hits,normal,random,sub,unit,width} from './geo.js'

// Stencilled glyphs are in runway coordinates. No fonts, image assets or
// labels to stream, and both ends read upright from the arriving aircraft.
// A stroke grid keeps the sloping parts of 2, 4, 7 and R sharp on small fields.
const paths={
  0:[[1,1,1,9,6,9,6,1,1,1]],1:[[1.4,3.1,4,1,4,9]],
  2:[[1,2.4,1,1,6,1,6,4,1,7.5,1,9,6,9]],
  3:[[1,1,6,1,6,9,1,9],[2,5,6,5]],4:[[4,1,1,6.1,6.7,6.1],[5.5,3,5.5,9]],
  5:[[6,1,1,1,1,5,6,5,6,9,1,9]],6:[[6,1,1,1,1,9,6,9,6,5,1,5]],
  7:[[1,1,6,1,2,9]],8:[[1,1,1,9,6,9,6,1,1,1],[1,5,6,5]],
  9:[[6,5,1,5,1,1,6,1,6,9,1,9]],
  L:[[1,1,1,9,6,9]],C:[[6,1,1,1,1,9,6,9]],R:[[1,9,1,1,6,1,6,5,1,5],[3,5,6,9]]
}

function designation(ctx,ref,scale,paint){
  ctx.save()
  ctx.scale(scale,scale)
  ctx.lineWidth=1.46;ctx.strokeStyle=paint;ctx.lineCap='square';ctx.lineJoin='bevel'
  for(const [i,char] of Array.from(ref).entries()){
    const offset=i===2?-3.5:i===0?-7.9:.9
    const rise=i===2?12:0
    ctx.beginPath()
    for(const line of paths[char]||[]){
      ctx.moveTo(offset+line[0],rise+line[1])
      for(let j=2;j<line.length;j+=2)ctx.lineTo(offset+line[j],rise+line[j+1])
    }
    ctx.stroke()
  }
  ctx.restore()
}

function runway(ctx,f,o,ink,far){
  const p=f.p[0],q=f.p.at(-1),w=width(f.tags),span=dist(p,q)
  if(w<2||span<50)return
  const r=random(hash(f.id)),t=f.tags
  const sand=['sand','gravel','dirt','earth','grass','compacted'].includes(t.surface)
  const mat=sand?9:t.surface==='concrete'?13:15
  const tone=sand?191:mat===13?166:183
  const dark=ink(mat,tone-27,0,'#4a4944')
  const white=ink(mat,223,255,'#ede9d6')
  const half=w*.5,scale=Math.min(1.54,w*.039,span/340)
  ctx.save()
  ctx.translate(...sub(p,o))
  ctx.rotate(Math.atan2(q[1]-p[1],q[0]-p[0])+Math.PI*.5)
  // The ground ink ends square to the strip. It does not acquire the
  // rounded railway and street caps or a painted line through its numbers.
  ctx.fillStyle=dark
  ctx.fillRect(-half-1.35,-span-1.35,w+2.7,span+2.7)
  ctx.fillStyle=ink(mat,tone,0,sand?'#62492e':mat===13?'#898686':'#535457')
  ctx.fillRect(-half,-span,w,span)
  if(!far){
    ctx.fillStyle=ink(mat,tone-7)
    for(let j=-half+3.15;j<half-1;j+=3.15)ctx.fillRect(j,-span,.072,span)
    for(let j=15;j<span-5;j+=21)ctx.fillRect(-half,-j,w,.062)
  }
  const starts=(t.ref||'').split('/')
  const firstMark=6+22*scale+(starts[0]?.length===3?29:16)*scale
  const gap=Math.max(1,Math.round((span-firstMark*2)/(scale*27)))
  const step=(span-firstMark*2)/gap
  const stripe=far?1.54:w>39?.86:.57
  ctx.fillStyle=white
  for(let i=0;i<gap;i++)ctx.fillRect(-stripe*.5,-firstMark-(i+.77)*step,stripe,step*.57)
  for(let end=0;end<2;end++){
    ctx.save()
    if(end){ctx.translate(0,-span);ctx.rotate(Math.PI)}
    const ref=starts[end]||''
    const count=w>=52?8:w>=39?6:w>=27?5:4,unit=(half-2.1)/(count+.38)
    const wide=far?1.2:Math.min(.66,w*.019)
    ctx.fillStyle=white
    ctx.fillRect(-half+.91,-span,wide,span)
    ctx.fillRect(-half+.91,-3.8,w-1.82,far?1.9:1.19)
    for(const sign of [-1,1]){
      ctx.save()
      ctx.scale(sign,1)
      for(let i=0;i<count;i++)ctx.fillRect(1.13+unit*i,-6-17*scale,unit*.58,17*scale)
      // Paired touchdown panels and the broad aiming blocks are separate
      // from the piano keys, leaving a generous clear margin around the ID.
      const aim=Math.min(296,span*.22)
      for(const run of [aim*.61,aim,aim*1.42]){
        const main=run===aim
        if(run-6<firstMark||run+24>span*.48)continue
        const size=main?scale*2.92:scale*.72
        const tracks=main?1:w>33?3:2
        for(let k=0;k<tracks;k++){
          ctx.fillStyle=white
          ctx.fillRect(w*.214+k*size*1.81,-run,size,(main?23:13)*scale)
        }
      }
      if(!far){
        for(let i=0;i<24;i++){
          const x=r(.048,.159)*w,z=r(.68,1.4)*aim
          ctx.fillStyle=ink(mat,tone-r(18,56))
          ctx.fillRect(x,-z,r(.09,.34),r(4,29))
        }
      }
      ctx.restore()
    }
    ctx.translate(0,-6-20*scale-(ref.length===3?22:10)*scale)
    designation(ctx,ref,scale,white)
    ctx.restore()
  }
  ctx.restore()
}

function taxi(ctx,f,o,ink,far,detail){
  const stand=f.tags.aeroway==='parking_position'
  const paint=ink(13,216,-255,'#f4c65b')
  const w=width(f.tags)
  ctx.beginPath()
  for(const [i,p] of f.p.entries()){
    const q=sub(p,o)
    if(i)ctx.lineTo(...q)
    else ctx.moveTo(...q)
  }
  if(!detail){
    if(stand)return
    ctx.strokeStyle=ink(13,154,0,'#79736b')
    ctx.lineWidth=w+.85;ctx.stroke()
    ctx.strokeStyle=ink(13,186,0,'#95918a')
    ctx.lineWidth=w;ctx.stroke()
    return
  }
  ctx.strokeStyle=paint
  ctx.lineWidth=far?.98:stand?.22:.31
  ctx.stroke()
  if(!stand||far)return
  const p=f.p.at(-1),u=unit(sub(p,f.p.at(-2))),v=normal(u)
  const len=dist(f.p[0],p)
  ctx.save()
  ctx.translate(...sub(p,o));ctx.rotate(Math.atan2(v[1],v[0]))
  ctx.fillStyle=paint
  ctx.fillRect(-2,0,4,.26)
  const pad=f.apron?f.apron.model.span*.566:Math.min(19,len*.29)
  if(pad>3){
    for(const sign of [-1,1]){
      ctx.fillRect(pad*sign,.11,.15,pad*1.42)
      ctx.fillRect(pad*sign-1,.11,2,.16)
    }
  }
  if(f.apron){
    const d=f.apron.model.length
    ctx.fillStyle=ink(13,206,232,'#efe8c8')
    for(const sign of [-1,1]){
      ctx.fillRect((pad+1.06)*sign,-2.8,.214,d+6)
      ctx.fillRect((pad+3.12)*sign,-2.8,.214,d*.58)
      for(let j=0;j<d*.57;j+=2.2){
        ctx.save()
        ctx.translate((pad+2.08)*sign,j-2.3)
        ctx.rotate(.55*sign);ctx.fillRect(-1.2,0,2.4,.139);ctx.restore()
      }
      ctx.fillRect(2.7*sign-.97,d*.71,1.94,.289)
    }
  }
  if(len>36){
    ctx.fillStyle=ink(13,117,0,'#3d3e3f')
    const board=f.apron?f.apron.model.length+5.5:pad*1.64
    ctx.fillRect(-3.2,board,6.4,3.6)
    ctx.translate(-2.98,board+.22)
    ctx.fillStyle=paint
    ctx.font='bold 3.3px sans-serif'
    ctx.textAlign='center'
    ctx.fillText(f.tags.ref||'',2.98,2.76,5.78)
  }
  ctx.restore()
}

// Draw across all features in passes. A taxiway's surface must not
// obscure the centreline of another, or carve a notch in the runway.
export function paintAirfield(ctx,fs,origin,ink,plans,box){
  const ways=fs.filter(f=>f.kind==='line'&&f.tags.aeroway&&f.tags.surface!=='water')
  if(!ways.length&&!plans?.length)return
  const far=!ink
  if(!ink)ink=(m,a,b,colour)=>colour
  const strips=ways.filter(f=>f.tags.aeroway==='runway')
  const paths=ways.filter(f=>f.tags.aeroway==='taxiway'||f.tags.aeroway==='parking_position'&&!plans?.some(p=>p.stands3d.has(f.id)))
  for(const plan of plans||[])for(const f of plan.stands3d.values()){
    if(!box||hits(f.box,box))paths.push(f)
  }
  ctx.save()
  ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([])
  // The atlas lead-ins stop at the outer apron. Connect those centre lines
  // to each actual stand and pave the strip below the passenger bridges.
  for(const f of paths)if(f.apron){
    const {from,to,width:w}=f.apron,u=unit(sub(to,from)),span=dist(from,to)
    ctx.save();ctx.translate(...sub(from,origin));ctx.rotate(Math.atan2(u[1],u[0]))
    ctx.fillStyle=ink(13,188,0,'#928f87')
    ctx.fillRect(-1,-w*.5,span+6,w)
    ctx.fillStyle=ink(13,167,0,'#757779')
    ctx.fillRect(2,-w*.5,5.8,w)
    ctx.fillStyle=ink(13,213,198,'#eeebd5')
    for(const edge of [2,7.8])ctx.fillRect(edge,-w*.5,.19,w)
    for(let x=-w*.5;x<w*.5-1;x+=3.3)ctx.fillRect(4.86,x,.139,1.47)
    ctx.restore()
  }
  for(const f of paths)taxi(ctx,f,origin,ink,far,false)
  for(const f of paths)taxi(ctx,f,origin,ink,far,true)
  for(const f of strips)runway(ctx,f,origin,ink,far)
  // Supervised apron crossings have a marked corridor and a stop bar.
  // End at the boarding head, short of the active aircraft lead-in.
  if(!far)for(const plan of plans||[])for(const {boarding} of plan.bays||[]){
    if(boarding?.boardingPath!=='apron'||box&&!hits(boarding.box,box))continue
    const [a,b,c]=boarding.p,u=unit(sub(c,b)),v=normal(u)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(...sub(a,origin));ctx.lineTo(...sub(b,origin));ctx.lineTo(...sub(c,origin))
    ctx.strokeStyle=ink(13,213,198,'#eeebd5');ctx.lineWidth=2.2;ctx.stroke()
    ctx.strokeStyle=ink(13,167,0,'#757779');ctx.lineWidth=1.84;ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(...sub(add(c,v,-1.1),origin));ctx.lineTo(...sub(add(c,v,1.1),origin))
    ctx.strokeStyle=ink(13,216,-255,'#f4c65b');ctx.lineWidth=.33;ctx.stroke()
    ctx.restore()
  }
  // Mark holding positions outside the edge on actual entry spurs.
  ctx.fillStyle=ink(13,216,-255,'#f4c65b')
  for(const f of paths)for(const strip of strips){
    const w=width(f.tags),offset=width(strip.tags)*.5+5.6
    for(const [a,b] of [[f.p[0],f.p[1]],[f.p.at(-1),f.p.at(-2)]]){
      if(!strip.p.some(p=>dist(p,a)<.15)||dist(a,b)<offset+2)continue
      const d=unit(sub(b,a)),v=normal(d)
      ctx.save()
      ctx.translate(...sub(add(a,d,offset),origin));ctx.rotate(Math.atan2(v[1],v[0]))
      for(const z of [-.45,.2])ctx.fillRect(-w*.43,z,w*.86,.31)
      for(let x=-w*.43;x<w*.41;x+=.96)ctx.fillRect(x,-1.22,.59,.29)
      ctx.restore()
    }
  }
  ctx.restore()
}
