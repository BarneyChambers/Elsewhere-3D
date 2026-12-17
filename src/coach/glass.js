import {windowDecals} from './personal.js'
import {clamp,mix} from '../../Elsewhere/src/math.js'
import {M,joint,rubber,iron,chrome,steel,white,ivory,signs,delta,lerp3,sweep} from './mesh.js'
import {wingMirror} from './mounts.js'
import {beltAt} from './skin.js'
import {dropAt} from './passenger.js'

// Interpolate in the quadrilateral, rather than wrapping a texture over a
// solid roof. Both the outside view and the driver's view use these panes.
function pane(m,at,{split=false,frame=.038,weather=true,blind=false,screen=false,trim=chrome,rail=M.chrome,bowed=false}={}){
  const q=(u,v,b=0)=>at(u,v,b)
  const rim=(u,v,z=0)=>[q(u,v,z),q(1-u,v,z),q(1-u,1-v,z),q(u,1-v,z)]
  const outer=rim(0,0)
  if(bowed&&m.near&&!m.p.wreck){
    const width=Math.hypot(...outer[1].map((v,i)=>v-outer[0][i]))
    const fw=clamp(frame/Math.max(width,.088),.012,.245)
    const fh=clamp(frame/(m.p.top-m.p.sill),.027,.124)
    // Subdivide both axes to keep compound glass inside its seal, even
    // where a long pane wraps from a wide shoulder to a narrow roof.
    const strip=(u1,u2,v1,v2,c,t,z=0)=>{
      const n=Math.max(1,Math.ceil((u2-u1)*width*(m.fine?4:2)))
      for(let j=0;j<n;j++){
        const a=mix(u1,u2,j/n),b=mix(u1,u2,(j+1)/n)
        m.quad(q(a,v1,z),q(b,v1,z),q(b,v2,z),q(a,v2,z),c,t)
      }
    }
    const h=m.fine?[0,fh,.27,.521,.765,1-fh,1]:[0,fh,.51,1-fh,1]
    for(let i=1;i<h.length;i++){
      const a=h[i-1],b=h[i]
      if(blind)strip(0,1,a,b,white,M.paint)
      else if(i===1||i===h.length-1)strip(0,1,a,b,trim,rail)
      else{
        strip(0,fw,a,b,trim,rail)
        strip(1-fw,1,a,b,trim,rail)
        m.pane(()=>strip(fw,1-fw,a,b,screen?0x435766:0x364959,screen?M.screen:M.glass))
        if(m.fine&&(i===2||i===h.length-2)){
          const v=i===2?a:b,d=(b-a)*(i===2?.414:-.504)
          for(const u of [fw,1-fw]){
            const e=clamp(.061/width,.018,.13)*(u<.5?1:-1)
            m.tri(q(u,v,.005),q(u+e,v,.005),q(u,v+d,.005),trim,rail)
          }
        }
      }
    }
    return
  }
  if(blind){m.quad(...outer,white,M.paint);return}
  const w=Math.max(.08,Math.hypot(...outer[1].map((v,i)=>v-outer[0][i])))
  const h=Math.max(.08,Math.hypot(...outer[2].map((v,i)=>v-outer[1][i])))
  const fw=Math.min(frame/w,.228),fh=Math.min(frame/h,.205)
  const inner=rim(fw,fh)
  m.ring(outer,inner,trim,rail)
  if(m.near){
    if(m.fine){
      const welt=rim(fw*.71,fh*.68,.004)
      m.ring(welt,inner,rubber,M.rubber)
      const rebate=rim(fw,fh,-.012)
      m.ring(inner,rebate,iron,M.steel)
    }
  }
  if(!m.p.wreck||!weather){
    m.pane(()=>m.quad(...inner,screen?0x435766:0x364959,screen?M.screen:M.glass))
  }else if(m.near){
    for(let i=0;i<7;i++){
      const u=mix(fw,1-fw,i/7),v=mix(fw,1-fw,(i+1)/7)
      m.tri(q(u,fh),q(v,fh),q(mix(u,v,.6),fh+[.13,.31,.064,.09,.17,.046,.224][i]),0x586968,M.glass)
    }
  }
  if(split){
    const t=.021/w
    m.quad(q(.5-t,0,.006),q(.5+t,0,.006),q(.5+t,1,.006),q(.5-t,1,.006),trim,rail)
  }
}
export function window(m,a,b,c,d,options={}){
  const n=options.normal??[Math.sign(a[0]),0,0]
  pane(m,(u,v,t)=>lerp3(lerp3(a,b,u),lerp3(d,c,u),v).map((v,i)=>v+n[i]*t),options)
}

// Cross-sections rise from both rain gutters into a convex roof. The
// optional sunroof follows the pressing so the glass meets all four edges.
function archedRoof(m,p,col,tex){
  const {cabEnd:b,crown:f,top,roof,roofW:w,kit}=p
  const glass=kit.sunroof&&f-b>.84&&!kit.rack&&m.near
  const pt=(t,u)=>{
    const x=mix(b,f,t),drop=dropAt(p,x)
    const r=Math.abs(u)
    const y=roof-drop-.035*r*r-.021*Math.max(0,(r-.721)/.279)
    return [x,Math.max(y,top-drop+.008),w*u]
  }
  const levels=m.fine?[0,.09,.211,.326,.495,.678,.764,.901,1]:m.near?[0,.211,.326,.593,.764,1]:[0,.521,1]
  const edge=(u,s)=>[mix(b,f,u),top-dropAt(p,mix(b,f,u))-.007,s*w]
  for(let j=1;j<levels.length;j++){
    const u=levels[j-1],v=levels[j]
    const patch=(a,h,k,l,d,c,t)=>m.quad(...[pt(a,k),pt(h,k),pt(h,l),pt(a,l)].map(q=>delta(q,0,d)),c,t)
    for(const s of signs){
      const row=m.near?[0,.639,.859,1]:[0,1]
      for(let i=1;i<row.length;i++){
        const pane=glass&&u>=.326&&v<=.764&&i===1
        patch(u,v,s*row[i-1],s*row[i],0,pane?0x394a54:col,pane?M.glass:tex)
        for(const t of [u,v]){
          if(t!==0&&t!==1)continue
          const a=s*row[i-1],d=s*row[i]
          m.quad(edge(t,a),edge(t,d),pt(t,d),pt(t,a),col,tex)
        }
      }
      m.quad(edge(u,s),edge(v,s),pt(v,s),pt(u,s),col,tex)
      if(m.near){
        const a=delta(edge(u,s),0,.002,.003*s),d=delta(edge(v,s),0,.002,.003*s)
        m.quad(a,d,delta(d,0,.017),delta(a,0,.017),p.key==='executive'?chrome:iron,p.key==='executive'?M.chrome:M.rubber)
        if(glass&&u>=.326&&v<=.764){
          patch(u,v,s*.633,s*.658,.003,rubber,M.rubber)
          if(u===.326)patch(u,u+.014,0,s*.633,.003,rubber,M.rubber)
          if(v===.764)patch(v-.014,v,0,s*.633,.003,rubber,M.rubber)
        }
      }
    }
    if(m.near)m.quad(edge(u,-1),edge(v,-1),edge(v,1),edge(u,1),0x333238,M.fabric)
  }
  if(p.wagon&&m.near&&!kit.rack&&!kit.wings&&p.trim<3){
    for(const s of signs){
      const beam=t=>delta(pt(t,s*.838),0,.067)
      for(const t of [.103,.523,.903])m.bar(pt(t,s*.838),beam(t),.065,.059,rubber,M.rubber)
      const cuts=[.103,.251,.523,.72,.903]
      for(let i=1;i<cuts.length;i++)m.bar(beam(cuts[i-1]),beam(cuts[i]),.031,.052,iron,M.steel)
    }
  }
}
function roofPanel(m,p){
  const {crown,cabEnd,roof,roofW,top}=p
  if(p.open)return
  const flat=p.utility||p.brass
  const dark=p.vinyl||p.key==='hearse'||p.key==='limousine'&&p.trim%2||p.brass
  const contrast=p.fins||p.key==='mini'||p.key==='surf'||p.key==='kei'&&p.contrast>1||p.key==='police'
  const col=p.key==='police'?0xebebe3:dark?0x303033:contrast?ivory:white
  const tex=p.key==='police'?M.matte:dark?M.fabric:contrast?M.secondary:M.paint
  if(p.cap)return archedRoof(m,p,col,tex)
  const over=flat?.045:.019
  const f=crown+over,b=cabEnd-over
  if(!m.near&&p.key!=='targa'){
    m.box((b+f)/2,(roof+top)/2,0,f-b,roof-top,roofW*2,col,tex)
    return
  }
  const q=(x,h,w)=>[x,h,w]
  const profile=(x,t)=>{
    const w=roofW+t*.013,y=roof-t*(flat?.014:p.crownRise*.635)
    return [q(x,top,-w),q(x,y-.033,-w*.973),q(x,y-.009,-w*.781),
      q(x,y,0),q(x,y-.009,w*.781),q(x,y-.033,w*.973),q(x,top,w)]
  }
  const a=profile(b,1),d=profile(f,1)
  const rows=[a,profile(mix(b,f,.179),0),profile(mix(b,f,.704),0),d]
  if(p.raised){
    for(const [i,row] of rows.entries()){
      const end=i===0||i===3
      for(let j=1;j<=5;j++){
        row[j][1]-=(end?.089:0)+(j===1||j===5?.046:0)
        row[j][2]*=end?.875:.946
      }
    }
  }
  if(p.key!=='targa'){
    sweep(m,rows,col,tex)
    m.fan(a,col,tex);m.fan(d.reverse(),col,tex)
    if(m.near)m.quad(q(b,top,-roofW),q(f,top,-roofW),q(f,top,roofW),q(b,top,roofW),0x39373a,M.fabric)
  }else{
    m.block(b+.109,top+.039,0,.223,.095,roofW*2+.062,.045,0x363636,M.steel)
    m.block(f-.045,top+.023,0,.138,.069,roofW*2+.032,.038,white,M.paint)
  }
  if(!m.near)return
  if(p.kit.sunroof&&f-b>.84&&!p.brass&&!p.panel&&!p.high&&!p.kit.rack&&p.key!=='targa'){
    const x=b+(f-b)*.562
    m.block(x,roof+.002,0,(f-b)*.456,.018,roofW*1.393,.075,rubber,M.rubber)
    m.quad([x-(f-b)*.211,roof+.014,-roofW*.668],[x+(f-b)*.211,roof+.014,-roofW*.668],
      [x+(f-b)*.211,roof+.014,roofW*.668],[x-(f-b)*.211,roof+.014,roofW*.668],0x43525c,M.glass)
  }else if((p.panel||p.high||p.rugged)&&p.kit.carrier!==9){
    for(const v of [-.64,-.32,0,.32,.64])m.box((b+f)/2,roof-.006,v*roofW,(f-b)*(p.raised?.456:.837),.034,.046,0xececec,tex)
  }
  for(const s of signs){
    if(p.raised){
      const z=s*roofW
      m.box((b+f)/2,top+.065,z,f-b,.041,.056,chrome,M.steel)
      m.box((b+f)/2,top+.04,z,f-b,.012,.057,iron,M.rubber)
    }
    if(p.key!=='targa')m.box((b+f)/2,top+.009,s*(roofW+.01),f-b,.026,.031,dark?iron:p.era<1985?chrome:0xe2e2e2,dark?M.steel:p.era<1985?M.chrome:M.paint)
    if(p.wagon&&!p.utility&&!p.kit.rack&&!p.kit.wings&&!['hearse','trike','brake','hillclimb'].includes(p.key)&&p.trim<3){
      const z=s*roofW*.814
      m.bar([b+.129,roof+.063,z],[f-.129,roof+.063,z],.041,.052,iron,M.steel)
      for(const x of [b+.137,f-.137])m.box(x,roof-(p.raised?.028:.002),z,.096,p.raised?.207:.153,.058,rubber,M.rubber)
    }
  }
}
export function screen(m,p,front=true){
  const {top,glassW,roofW}=p
  const s=front?1:-1,base=front?p.front:p.rear,apex=front?p.crown:p.cabEnd
  const split=front&&(p.brass&&p.trim%2||p.key==='military'||p.key==='surf'||p.key==='field'||p.highCab&&p.face.visor)
  const trim=p.key==='police'?ivory:p.open||p.era<1968?chrome:white,tex=trim===ivory?M.matte:trim===white?M.paint:M.chrome
  const bowed=p.bow&&m.near&&!p.wreck
  const edge=top-dropAt(p,apex)
  const at=(u,t,q=0)=>{
    const offset=bowed?t*(1-t)*4:0
    const bulge=bowed?p.bow*(1+1.46*u*(1-u)):0
    return [mix(base,apex,t)+(q+bulge*offset)*s,mix(beltAt(p,base),edge,t),
      (u*2-1)*(mix(glassW,roofW,t)+.022*offset)]
  }
  const closed=!front&&(p.truck||p.panel&&!['surf','minibus','keivan','camper'].includes(p.key))
  pane(m,at,{split,screen:front,blind:closed,trim,rail:tex,bowed,frame:p.brass?.058:p.open?.028:.045})
  if(!m.near)return
  windowDecals(m,p,at,front)
  if(front||!p.open)for(const u of [0,1]){
    if(bowed){
      const n=m.fine?4:2
      for(let j=0;j<n;j++)m.bar(at(u,j/n),at(u,(j+1)/n),.053,.056,trim,tex)
    }else m.beam(at(u,0),at(u,1),p.open?.028:.039,trim,tex,6,p.open?.022:.027)
  }
  if(front){
    const c=0x222526
    if(p.visor&&!p.brass){
      const x=p.crown+.176,z=p.roofW+.036
      m.bar([x,top+.019,-z],[x,top+.019,z],.041,.271,p.rugged?iron:white,p.rugged?M.steel:M.paint)
      for(const s of signs){
        m.bar(at(s>0?1:0,.849,.015),[x+.096,top+.024,z*s],.025,.023,steel,M.steel)
        if(p.truck||p.bed)for(const i of [1,2]){
          m.block(x+.113,top+.049,z*s*i*.384,.083,.047,.074,.013,0xe89438,M.amber)
        }
      }
    }
    // The first person windscreen supplies its own moving wiper blades.
    if(!p.brass&&m.fine)for(const u of [.37,.82]){
      m.bar(at(u,.033,.018),at(u-.247,.125,.018),.009,.014,c,M.rubber)
      m.bar(at(u-.379,.123,.022),at(u-.036,.128,.022),.012,.019,c,M.rubber)
    }
    if(p.brass||p.key==='field'){
      const divider=p.top-p.sill>.705?.683:.212
      m.bar(at(0,divider,.011),at(1,divider,.011),.023,.032,iron,M.steel)
    }
    if(p.open)m.bar(at(0,1),at(1,1),.045,.062,trim,tex)
    if(p.era>1944&&m.fine&&!p.high)m.move(joint.trim,0,0,0,()=>{
      m.beam(at(.5,.978,-.018),at(.5,.842,-.087),.011,iron)
      const [x,y,z]=at(.5,.846,-.088)
      m.box(x,y,z,.053,.075,.243,rubber,M.rubber)
      m.box(x-.027,y,z,.012,.053,.21,0x849191,M.chrome)
    })
  }else if(p.panel){
    // Locate the upper hinges and split seam on the rear glazing itself.
    // Their offsets from the bumper change with the door rake.
    for(const u of [.022,.978])m.bar(at(u,.67,.02),at(u,.815,.02),.052,.043,steel,M.steel)
    m.bar(at(.5,0,.027),at(.5,1,.027),.027,.021,rubber,M.rubber)
    m.bar([p.R-.028,p.tail,0],at(.5,0,.027),.027,.021,rubber,M.rubber)
  }
}
function mirror(m,p,s){
  if(!m.near)return
  const {sill,w}=p
  const {x,y,z:span,tall,round,h,d}=wingMirror(p),z=s*span
  const bright=p.era<1984||p.fins||p.brass
  const col=bright?chrome:p.sport||p.kit.mirrors===1?white:rubber
  const tex=bright?M.chrome:col===white?M.paint:M.rubber
  m.beam([x+.071,sill-.027,s*(w-.048)],[x,y,z],tall?.021:.016,bright?chrome:iron,bright?M.chrome:M.steel,6,.026)
  if(tall)m.beam([x+.052,y+.263,s*(w-.091)],[x,y+.128,z],.018,iron,M.steel)
  if(round){
    m.beam([x+.04,y,z],[x-.022,y,z],.053,chrome,M.chrome,10,.083,true)
    m.disk([x-.024,y,z],.069,0x869697,M.chrome,10)
  }else{
    m.block(x,y,z,.121,h,d,.033,col,tex,.022)
    m.box(x-.064,y-.006,z,.009,h*.763,d*.818,0x8f9da1,M.chrome)
  }
}
function funeralPanel(m,p,s,a,b,end,upper){
  const {rear,cabEnd,sill,top,glassW,roofW}=p
  const lo=mix(rear,end,.713),hi=mix(cabEnd,upper,.701)
  m.quad(a(rear),a(lo),b(hi),b(cabEnd),0x262427,M.fabric)
  window(m,a(lo),a(end),b(upper),b(hi),{trim:chrome,frame:.054,normal:[0,0,s]})
  if(!m.near)return
  const at=(u,v,out=.024)=>[mix(mix(rear,lo,u),mix(cabEnd,hi,u),v),
    mix(sill,top,v),s*(mix(glassW,roofW,v)+out)]
  for(const y of [.031,.954])m.bar(at(0,y),at(1,y),.023,.028,chrome,M.chrome)
  const points=[[.186,.287],[.227,.23],[.314,.214],[.396,.294],[.54,.617],[.623,.738],[.709,.779],[.792,.712]]
  for(let i=1;i<points.length;i++)m.bar(at(...points[i-1]),at(...points[i]),.043,.034,chrome,M.chrome)
  for(const i of [0,4,7]){
    const [u,v]=points[i]
    m.beam(at(u,v,.004),at(u,v,.061),i===4?.059:.047,chrome,M.chrome,10)
    m.beam(at(u,v,.061),at(u,v,.068),.021,iron,M.steel,8)
  }
  for(let i=0;i<9;i++){
    const u=(i+.36)/9
    const pleat=v=>[mix(mix(lo,end,u),mix(hi,upper,u),v),mix(sill,top,v),s*(mix(glassW,roofW,v)-.034)]
    m.bar(pleat(.022),pleat(.95),.071,.059,i%2?0x857970:0xa1927e,M.fabric)
  }
}
export function greenhouse(m,p){
  const {sill,top,front,crown,rear,cabEnd,doorA,doorB,glassW,roofW,open}=p
  const metal=p.era<1976||p.key==='limousine'
  const shade=p.key==='police'?ivory:metal?chrome:p.rugged||p.panel?white:rubber
  const t=shade===ivory?M.matte:metal?M.chrome:shade===white?M.paint:M.rubber
  screen(m,p)
  if(!open)screen(m,p,false)
  roofPanel(m,p)
  const rearCovered=p.panel&&!['surf','keivan','minibus','camper'].includes(p.key)||p.key==='hearse'||p.landau
  for(const s of signs){
    const a=x=>[x,beltAt(p,x),glassW*s],b=x=>[x,top-dropAt(p,x),roofW*s]
    const cut=doorB-.012,upper=Math.max(cabEnd+.016,doorB-(p.sport?.036:.046))
    const side=(x1,x2,x3,x4,opaque=false,fr=.037)=>{
      const options={normal:[0,0,s],trim:shade,rail:t,blind:opaque,frame:fr}
      if(p.bow&&m.near&&!p.wreck){
        // Continue both the screen's curvature and the rising belt line
        // across the side panes, including the hinged quarter-light.
        const arc=x=>x===front?1:x===rear?-1:0
        const at=(u,v,q)=>{
          const x=mix(x1,x2,u),bend=4*v*(1-v),head=mix(x4,x3,u)
          return [mix(x,head,v)+p.bow*bend*mix(arc(x1),arc(x2),u),
            mix(beltAt(p,x),top-dropAt(p,head),v),s*(mix(glassW,roofW,v)+.022*bend+q)]
        }
        return pane(m,at,{...options,bowed:true})
      }
      window(m,a(x1),a(x2),b(x3),b(x4),options)
    }
    if(!open){
      if(!p.truck&&(!p.bed||p.crew)&&doorB-rear>.35){
        if(p.key==='hearse')funeralPanel(m,p,s,a,b,cut,upper)
        else if(rearCovered){
          side(rear,cut,upper,cabEnd,true)
          if(m.near){
            const breaks=p.landau?1:3
            for(let i=0;i<breaks;i++){
              const u=(i+.31)/breaks
              m.bar(delta(a(mix(rear,cut,u)),0,.008,.001*s),delta(b(mix(cabEnd,upper,u)),0,-.02,.001*s),.017,.018,0xd6d6d6,M.paint)
            }
            if(p.landau)m.bar(delta(a(rear+.31),0,.103,s*.017),delta(b(upper-.352),0,-.091,s*.019),.035,.038,chrome,M.chrome)
          }
        }else{
          const count=p.key==='limousine'?Math.max(2,Math.floor((cut-rear)/.691)):
            p.key==='minibus'||p.key==='surf'?Math.max(3,Math.round((cut-rear)/.681)):
            p.wagon&&cut-rear>1.324?2:1
          const taper=p.wagon?.078:p.form==='coupe'?.21:.132
          const start=Math.min(rear+taper,cut-.062),end=Math.min(cabEnd+taper,upper-.054)
          side(rear,start,end,cabEnd,true)
          for(let i=0;i<count;i++){
            const h=i/count,k=(i+1)/count
            side(mix(start,cut,h),mix(start,cut,k),mix(end,upper,k),mix(end,upper,h),p.key==='camper'&&i===1,p.key==='limousine'?.027:.039)
          }
        }
      }else side(rear,cut,upper,cabEnd,true)
    }
    const windTop=crown-(p.sliding?.174:.011)
    if(!open){
      side(doorA,front,crown,windTop,front-doorA<.164,.022)
      if(m.near)m.bar(a(cut),b(upper),.038,.041,p.rugged?white:rubber,p.rugged?M.paint:M.rubber)
    }
    m.door(s,()=>{
      if(!open&&p.key!=='targa'){
        const quarter=p.era<1975||p.cabover||p.key==='military'
        if(quarter&&windTop-upper>.45){
          const u=p.brass?.747:.803,v=p.brass?.74:.854
          const end=mix(cut,doorA,u),roof=mix(upper,windTop,v)
          side(cut,end,roof,upper,false,.032)
          side(end,doorA,windTop,roof,false,.022)
        }else side(cut,doorA,windTop,upper,false,p.sport?.029:.04)
      }
      if(m.near){
        m.bar([cut,beltAt(p,cut)-.004,s*(glassW+.014)],[doorA,beltAt(p,doorA)-.004,s*(glassW+.014)],.027,.048,metal?chrome:rubber,metal?M.chrome:M.rubber)
        if(!p.brass)mirror(m,p,s)
      }
    })
    if(p.sliding&&m.near){
      const end=doorB-.411,z=s*(p.w+.021)
      m.box((rear+end)/2,sill-.114,z,end-rear,.046,.033,iron,M.steel)
      m.box((rear+end)/2,sill-.105,z+.02*s,end-rear,.017,.018,chrome,M.chrome)
      m.box(doorB-.172,sill-.136,z,.146,.061,.051,rubber,M.rubber)
    }
    if(open&&m.near){
      m.bar(a(rear),a(doorB),.036,.068,metal?chrome:rubber,metal?M.chrome:M.rubber)
      m.bar(a(doorA),a(front),.036,.068,metal?chrome:rubber,metal?M.chrome:M.rubber)
    }
  }
  if(open&&!p.kit.rollbar&&p.key!=='speedster'){
    const y=sill+.064
    m.block(rear+.109,y,0,.339,.117,p.w*1.586,.066,p.fins?0x703e30:rubber,M.fabric,.031)
    for(const z of [-.39,.39])m.box(rear+.115,y+.06,z,.363,.021,.063,iron,M.fabric)
  }
}
