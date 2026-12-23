import {chinesePodium} from './chinese-podiums.js'
import {avenueGap} from './chinese-tower-frames.js'
import {chineseCrown,financeFinish} from './chinese-towers.js'
import {T} from './surfaces.js'
import {add,area,at,dist,normal,scale,sub,unit} from './geo.js'
import {facingBlock,officeFace,officeTone} from './office-windows.js'
import {facadeSpace} from './facade-space.js'
import {towerRibs} from './tower-envelope.js'
import {boulevardCrown} from './arabian-crowns.js'
import {towerFinish} from './arabian-cladding.js'
import {cornerClearance} from './arabian-fins.js'
import {tradingOffice,tradingWall} from './arabian-trading.js'
import {boulevardFront} from './arabian-offices.js'
import {exchangeCrown} from './russian-crowns.js'
import {exchangeGlass} from './russian-offices.js'

// Real storeys stay inside the surveyed rectangle. The mechanical crown
// starts above the last usable ceiling. The same rings define its street
// mesh, roof exclusion and long-distance silhouette.
export function officeCrown(a,p,plan,levels){
  const {region}=a.quarter
  const crown=region==='ru'?exchangeCrown:region==='zh'?chineseCrown:boulevardCrown
  return crown(a,p,plan,levels)
}

function envelope(a,f,wall,blocks,face,detail){
  const reach=a.quarter.region==='zh'?1.5:1.21
  const returns=a.quarter.region==='zh'||a.quarter.region==='ar'?reach:0
  const {rise}=facadeSpace(f,wall,blocks,reach,returns)
  const limit=returns?avenueGap(wall,blocks,reach,returns):reach
  const corner=a.quarter.region==='ar'?cornerClearance(f,wall,blocks,reach):0
  const ribs={...wall,clearAbove:rise,limit,corner}
  // The sloped transfers may face another projecting office wall.
  // Keep their two-sided allowance separate from the existing rails.
  if(a.quarter.region==='ru')ribs.transferRise=facadeSpace(f,wall,blocks,2.39).rise
  towerRibs(a,ribs,face,detail)
}

// The rails lie on opaque jambs and slabs. Keep traversal, shattering
// and lighting independent of the sun shades and decorative screen.
export function officeWall(tile,f,a,wall){
  const {u,len,cols,levels,y,top,dy,front,dw,mid}=wall
  const space=facadeSpace(f,wall,tile.blocks)
  const gap=a.quarter.region==='zh'?avenueGap(wall,tile.fs,space.gap):space.gap
  const slim=Math.max(.018,Math.min(1,gap*.76))
  const q=(x,d=0)=>wall.q(x,d*slim)
  const {quarter:{region},variant}=a
  const finance=region==='zh'&&financeFinish(a,levels)
  const {trim,ink}=finance||(region==='ar'&&levels>=20?towerFinish(a):a)
  const m=tile.base,n=tile.near
  const high=levels>=20
  if(wall.index===0&&tradingOffice(f,a,levels)&&tradingWall(tile,a,wall,gap))return
  if(region==='ru'){
    exchangeGlass(tile,a,wall,gap)
    if(high)envelope(a,f,wall,tile.blocks,(...args)=>m.quad(...args),true)
    if(front&&wall.towerLobby)lobby(tile,a,wall,gap)
    return
  }
  const unit=len/cols
  const edge=region==='ar'?T.brass:T.metal
  const podium=high?2:1
  const seam=scale(ink,.68)
  const colour=finance?finance.light:region==='ar'?0xe79b48:0x96b3dd
  const course=(base,h,depth,c,material=T.metal)=>{
    m.panel(q(len*.5,depth),u,base,len,h,c,material,len*.39,h*.39)
    m.quad(at(q(0),base),at(q(len),base),at(q(len,depth),base),at(q(0,depth),base),seam,T.metal)
  }
  course(y+dy*podium-.28,.341,.37,ink)
  course(y+dy*podium+.061,.146,.374,trim,edge)
  if(high)course(y+dy*podium-.233,.066,.376,colour,T.tube)
  // Vertical blade fins, paired corner posts and the recessed office
  // bands span whole storeys, without a box per pane.
  for(let i=0;i<=cols;i++){
    const corner=i===0||i===cols
    const feature=corner||(region==='ar'?i%2===0:region==='zh'?(i+variant)%3===0:false)
    const width=corner?(finance?.15:region==='ar'?.149:.33):feature?.207:.089
    const x=corner?i?len-width*.5:width*.5:i*unit
    const start=y+dy*podium+.201
    const depth=feature?(region==='ar'?.59:.234):.112
    const finish=feature?trim:seam
    m.panel(q(x,depth),u,start,width,top-start,finish,edge)
    if(feature){
      for(const sign of [-1,1]){
        const t=x+width*.5*sign
        m.wall(q(t),q(t,depth),start,top-start,scale(finish,.61),T.metal)
      }
    }
  }
  for(let i=podium+1;i<levels;i++){
    const brace=region==='zh'?i%8===0:i%6===0
    const at=y+dy*i
    m.panel(q(len*.5,.07),u,at-.162,len,.261,seam,T.metal,len*.531,.139)
    if(brace)course(at-.24,.407,.24,ink,edge)
    if(high&&brace&&region==='ar')m.panel(q(len*.5,.249),u,at-.21,len,.086,trim,T.brass)
  }
  course(top-.24,.25,.28,ink)
  if(high)envelope(a,f,wall,finance&&tile.fs||tile.blocks,(...args)=>m.quad(...args),true)
  if(region==='ar'&&a.quarter.district==='boulevard')boulevardFront(tile,a,wall,gap)
  if(front&&wall.towerLobby)lobby(tile,a,wall,gap)
  else if(front&&!wall.door?.awning&&gap>1.56){
    const span=Math.min(dw+2.48,mid*2-.08,(len-mid)*2-.08)
    if(span>dw+.19){
      n.box(q(mid,.76),y+2.586,span,.09,1.55,ink,T.metal,u,true)
      n.box(q(mid,1.504),y+2.575,span,.127,.081,trim,edge,u)
      n.panel(q(mid,1.552),u,y+2.59,span-.14,.041,colour,T.tube)
    }
  }
  if(finance)chinesePodium(tile,wall,finance,gap)
}

// The rendered offices share a boulevard entrance with their glass neighbours.
export function boulevardStone(tile,f,a,w){
  boulevardFront(tile,a,w,w.gap)
  if(w.front)lobby(tile,a,w,w.gap)
}

// Each glass face needs four vertices on the horizon. Preserve real corner
// locations, lean and floor cadence when the worker changes its origin.
// Each vertex carries the number of bays, floor index and house salt.
export function towerSkyline(f,a,base,height,levels,origin,vertex,indices,blocks){
  const kind=({zh:75,ru:76,ar:77})[a.quarter.region]
  const put=(p,y,x,level,salt,tone)=>vertex(p[0]-origin[0],y,p[1]-origin[1],
    (x<<16)|(level<<8)|salt,kind,tone)
  const skirt=f.p.map(p=>vertex(p[0]-origin[0],base-4,p[1]-origin[1],a.ink,78))
  const cornice=[]
  const flip=area(f.p)>0?-1:1
  const shell=(p,q,r,s,c,mat)=>{
    const put=v=>vertex(v[0]-origin[0],v[1],v[2]-origin[1],c,mat===T.tube?79:78)
    const i=put(p),j=put(q),k=put(r),l=put(s)
    indices.push(i,j,k,k,l,i)
  }
  for(let i=0;i<4;i++){
    const j=(i+1)%4,l=f.p[i],r=f.p[j],salt=officeFace(a.seed,i,flip)
    const len=dist(l,r),cols=officeBays(len),u=unit(sub(r,l)),v=normal(u)
    const out=v.map(x=>x*flip)
    const q=(x,d=0)=>add(add(l,u,x),out,d)
    envelope(a,f,{q,u,out,len,cols,y:base,dy:height/levels,levels},blocks,shell,false)
    const tone=officeTone(a.c,facingBlock(f,l,u,out,len,blocks))
    const lo=put(l,base,0,0,salt,tone),hi=put(r,base,cols,0,salt,tone)
    const end=put(r,base+height,cols,levels,salt,tone),first=put(l,base+height,0,levels,salt,tone)
    indices.push(lo,hi,end,end,first,lo)
    const low=vertex(l[0]-origin[0],base,l[1]-origin[1],a.ink,78)
    const high=vertex(r[0]-origin[0],base,r[1]-origin[1],a.ink,78)
    indices.push(skirt[i],skirt[j],high,high,low,skirt[i])
    cornice.push(vertex(l[0]-origin[0],base+height,l[1]-origin[1],a.roof,78))
  }
  indices.push(cornice[0],cornice[1],cornice[2],cornice[2],cornice[3],cornice[0])
}

export const officeBays=len=>Math.min(28,Math.max(1,Math.floor(len/3.52)))

// Bring the actual tenant to the leading edge, above the moving leaf and
// below the first row of opening windows. The light and rain use the same
// anchors as the metalwork even when the sector lacks its detail batch.
function lobby(tile,a,w,gap){
  const {quarter:{region}}=a
  const finance=region==='zh'&&financeFinish(a,w.levels)
  const {trim,ink}=finance||a
  const {q,u,flip,mid,y,len,dw,door}=w
  const m=tile.base,n=tile.near
  const span=Math.min(len-.16,Math.max(dw+.43,5.86),2*Math.min(mid,len-mid)-.078)
  if(span<dw+.24||gap<.46)return
  const depth=Math.min(gap-.05,region==='ar'?1.51:region==='zh'?1.29:1.14)
  const plate=region==='ar'?T.brass:T.metal
  const lamp=finance?finance.light:region==='ru'?0xd0e6ff:0xffbc6d
  const height=y+2.552,edge=depth-.083
  const center=q(mid,depth)
  const gapLamp=span*.314
  // Office windows can reach 2.51 m, above the retail transom. Recess
  // the side rails and light fittings into the existing canopy in that bay.
  const inset=finance&&w.windows?.some(v=>!v.level&&v.base+v.h>height-.14&&
    Math.abs(v.x-mid)<(v.w+span)*.5+.012)
  const title=w.title||door.name
  const border=region==='ar'?.163:.076
  m.box(q(mid,edge*.5),height,span,.122,edge,ink,T.metal,u,true)
  m.box(q(mid,edge),height,span,.567,.155,ink,T.metal,u,true)
  const width=Math.min(span-border*2-.18,region==='ar'?2.773:span)
  tile.label(q(mid,depth+.007),u,height+.076,width,.413,title,ink,flip,{ink:trim,glow:true,rtl:region==='ar'})
  for(const h of [height,height+.512])m.box(q(mid,depth),h,span,.058,.056,trim,plate,u)
  for(const dir of [-1,1]){
    const x=mid+dir*(dw*.5+.118),end=mid+dir*(span*.5-.079)
    // Keep all uprights within the existing door reveals.
    m.box(q(x,.157),y+.012,.185,2.55,.112,ink,plate,u)
    n.panel(q(x,.222),u,y+.121,.053,2.27,trim,plate)
    if(region==='ru'){
      // The steel frame continues into the entrance as two tension rods.
      n.beam(at(q(end,.088),height+.939),at(q(end,edge),height+.54),.038,trim,T.metal,5)
      n.beam(at(q(x,.239),height-.315),at(q(x,edge-.08),height+.026),.068,trim,T.metal,4)
    }else if(region==='zh'){
      m.box(q(end,edge*.5),height-(inset?.006:.106),.161,.122,edge,trim,T.metal,u)
      n.box(q(end,edge*.5),height-(inset?.023:.123),.077,.021,edge,lamp,T.tube,u,true)
      n.panel(q(end,depth+.017),u,height+.138,.066,.287,lamp,T.tube)
    }else{
      const wing=(span-width)*.5-border-.166
      if(wing>.086)n.panel(q(mid+dir*(width*.5+.073+wing*.5),depth+.019),u,height+.117,wing,.342,trim,T.fret,Math.ceil(wing/.247),1)
      n.wall(q(end,.074),q(end,edge),height-.201,.692,trim,T.screen,3,2)
      m.panel(q(end,depth+.024),u,height+.053,border,.457,trim,T.screen,1,3)
    }
    const light=q(mid+dir*gapLamp,depth-.219)
    n.pole(light,height-(inset?.006:.046),.059,.138,ink,T.metal,8)
    n.pole(light,height-(inset?.02:.06),.014,.106,0xffe7b8,T.shopLamp,8)
  }
  const call=q(mid+dw*.5+.121,.241)
  n.box(call,y+1.176,.149,.262,.059,0x232729,T.metal,u)
  n.panel(q(mid+dw*.5+.121,.275),u,y+1.329,.108,.052,lamp,T.tube)
  n.panel(q(mid+dw*.5+.121,.278),u,y+1.211,.092,.078,0x898c8c,T.louver)
  const side=s=>tile.h(q(mid+s*span*.5,depth))
  door.awning={p:center,y:height,depth,span,left:side(-1),right:side(1)}
  door.shopLamp={kind:'fascia',p:q(mid,depth-.219),y:height-.06,out:door.out,gap:gapLamp,depth}
}
