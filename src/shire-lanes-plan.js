// The lane centreline, grade and width belong to the atlas. Work outwards
// from each of its edges. A row of cottages can have a stone walk facing
// an open meadow on the other side of exactly the same piece of road.
import {add,bounds,dist,dot,hash,hits,inShape,inside,mix,normal,pad,segDist2,segments,sub,unit,water,width} from './geo.js'
import {touchesJunction} from './junctions.js'

function survey(tile){
  if(tile.laneSurvey)return tile.laneSurvey
  const homes=[],areas=[],lines=[],bridges=[],halo=pad(tile.box,24)
  function reserve(a,b,r,f,k,path=false,deck=false){
    const along=deck&&unit(sub(b,a))
    lines.push({a,b,r,f,k,path,along,box:pad(bounds([a,b]),r+1.4)})
  }
  for(const f of tile.fs){
    const t=f.tags
    if(f.kind==='area'){
      if(t.building||water(t)||t.amenity==='parking'||t.landuse==='flowerbed'||t.leisure==='garden')
        areas.push({f,box:pad(f.box,1.4)})
      if(t['elsewhere:village']==='english'&&t.building&&!['shed','garage','roof','greenhouse'].includes(t.building))
        homes.push(f)
    }else if(f.kind==='point'){
      if(t.highway==='turning_circle')reserve(f.p[0],f.p[0],+t.diameter/2||7.5)
      else if(t.highway==='crossing')reserve(f.p[0],f.p[0],1.83,f,0,true)
      else if(t.natural==='tree'||t.amenity==='bench')reserve(f.p[0],f.p[0],t.amenity?1.02:.43)
    }else if(!t.tunnel&&(t.highway||t.barrier||t.waterway||t.railway==='rail')){
      const bridge=t.bridge&&tile.riverDecks?.get(f.id)?.shire
      if(bridge){
        bridges.push({p:f.p[0],tone:bridge.stone},{p:f.p.at(-1),tone:bridge.stone})
        if(tile.crossings?.length)continue
      }
      const path=['path','footway'].includes(t.highway)&&!t.footway&&!t.bridge
      const half=t.barrier?t.barrier==='hedge'?.34:.2:width(t)/2
      segments(f,halo,(a,b,u,v,s,e,len,k)=>{
        const r=f.widths?Math.max(f.widths[k-1],f.widths[k])*.5:half
        reserve(a,b,r+(t.bridge&&!f.atGrade?.55:.064),f,k,path)
      })
    }
  }
  // A river deck can continue along a short piece of an otherwise dry
  // approach. Never set a kerb or a clump across its supporting wing.
  for(const deck of tile.crossings||[]){
    const ps=deck.structure.path
    for(let i=1;i<ps.length;i++)reserve(ps[i-1],ps[i],deck.r+.51,null,0,false,true)
  }
  return tile.laneSurvey={homes,areas,lines,bridges}
}

function frontages(homes,a,u,out,half){
  const rows=[]
  for(const f of homes){
    let min=Infinity,max=-Infinity,gap=Infinity
    for(const p of f.p){
      const d=sub(p,a),x=dot(d,u)
      min=Math.min(min,x);max=Math.max(max,x)
      gap=Math.min(gap,dot(d,out)-half)
    }
    // Separate the deep garden plots and farmhouses at the edge of town
    // from the old high street. A shop may have its own paved forecourt.
    if(gap<.23||gap>7.45||max-min<3.2)continue
    rows.push({min,max,shop:f.tags.building==='retail'||!!f.tags.shop})
  }
  rows.sort((a,b)=>a.min-b.min)
  const runs=[]
  for(const row of rows){
    const prior=runs.at(-1)
    if(prior&&row.min-prior.max<9.3){
      prior.max=Math.max(prior.max,row.max)
      prior.paved=true
    }else runs.push({...row,paved:row.shop})
  }
  return runs.filter(r=>r.paved)
}

// Two perpendicular offsets meet on the angle bisector. On a hairpin,
// where the mitre would go past a survey knot, let the verge take over.
function bend(u,a,b,len,span){
  if(!a||!b)return
  const d=unit(sub(b,a)),cos=dot(u,d)
  if(cos<.72)return
  const tangent=dot(u,normal(d))/(1+cos)
  if(Math.abs(tangent)*span<Math.min(dist(a,b),len)*.36)return tangent
}

// A through walk is mitred at the bend. Beyond the last cottage the two
// courses narrow into a dropped nose and then the footpath is simply turf.
// Make that change over two flags, keeping full width at gates and drives.
function footway(run,{q,depth,pitch,head,tail,count,room}){
  const n=run.length,j=run[0].j
  const first=head!==undefined&&j===0,last=tail!==undefined&&j+n===count
  const free=(i,sign)=>room(q((j+i)*pitch+sign*.44,depth*.5),.57)===2
  const taperA=!first&&run[0].walk===2&&free(0,-1)
  const taperB=!last&&run[n-1].walk===2&&free(n,1)
  function back(i){
    if((!i&&taperA)||(i===n&&taperB))return depth*.34
    if((i===1&&taperA)||(i===n-1&&taperB))return depth*.81
    return depth
  }
  const p=[q(j*pitch,0),q((j+n)*pitch,0)]
  for(let i=n;i>=0;i--)
    if(i===0||i===n||taperA&&i<=2||taperB&&i>=n-2)p.push(q((j+i)*pitch,back(i)))
  return {p,box:bounds(p),back,first,last,taperA,taperB}
}

export function laneEdges(tile,f,a,b,u,v,start,end,len,k,draw){
  const half=width(f.tags)*.5,depth=half<2.6?1.03:1.19
  const head=bend(u,f.p[k-2],a,len,half+depth),tail=bend(u,b,f.p[k+1],len,half+depth)
  const all=survey(tile)
  const reach=pad(bounds([add(a,u,start),add(a,u,end)]),half+6.25)
  const vicinity=pad(reach,18)
  const homes=all.homes.filter(h=>hits(h.box,vicinity))
  const bridges=all.bridges.filter(b=>inside(b.p,vicinity))
  const lines=all.lines.filter(g=>hits(g.box,reach)&&!(g.f===f&&
    (g.k===k||g.k===k-1&&head!==undefined||g.k===k+1&&tail!==undefined)))
  const areas=all.areas.filter(g=>hits(g.box,reach))
  const closed=f.tags.sidewalk==='no'||f.tags.sidewalk==='separate'||f.tags.foot==='no'
  // A dipped stone can meet a footpath, but vehicle entrances and other
  // carriageways keep their entire width. Use the same exclusions for
  // flowers and grass so every opening stays clear.
  function room(p,r){
    if(touchesJunction(tile.junctions,p,r))return 0
    let value=2
    for(const g of lines){
      if(!inside(p,g.box)||segDist2(p,g.a,g.b)>=(r+g.r)**2)continue
      // A square-ended deck should meet the pitched stones directly.
      // Its half-width is a lateral reservation, not a circular end cap.
      if(g.along&&(dot(sub(p,g.a),g.along)<-r-.18||dot(sub(p,g.b),g.along)>r+.18))continue
      if(!g.path)return 0
      value=1
    }
    for(const {box,f} of areas)if(inside(p,box)&&
      (inShape(p,f)||f.p.some((a,i)=>segDist2(p,a,f.p.at(i-1))<r*r)))return 0
    return value
  }

  const count=Math.ceil(len/1.023),pitch=len/count
  const first=Math.max(0,Math.floor((start-6)/pitch)),last=Math.min(count,Math.ceil((end+6)/pitch))
  for(const side of [-1,1]){
    const out=[side*v[0],side*v[1]],seed=hash(f.id+'/verge/'+k+'/'+side,tile.seed)
    const rows=closed?[]:frontages(homes,a,u,out,half)
    const q=(x,z)=>{
      const d=half+z,shift=mix(head??0,tail??0,x/len)*side*d
      return add(add(a,u,x+shift),out,d)
    }
    const cells=[]
    // Cover the footprint with a circle just wider than both diagonals.
    // Every decision is made at a whole stone, including in a tile halo.
    for(let j=first;j<last;j++){
      const x=(j+.5)*pitch
      let walk=0
      if(rows.some(r=>x>=r.min-2.3&&x<=r.max+2.3)){
        const p=q(x,depth*.5),lo=j*pitch,hi=(j+1)*pitch
        const r=Math.max(dist(p,q(lo,0)),dist(p,q(hi,0)),dist(p,q(lo,depth)),dist(p,q(hi,depth)))
        walk=room(p,r+.047)
      }
      cells.push({j,walk})
    }
    const edges={seed,side,u,out,q,depth,room,pitch,bridges,head,tail,count}
    for(let i=0;i<cells.length;){
      const start=i,kind=!!cells[i].walk
      while(i<cells.length&&!!cells[i].walk===kind)i++
      const run=cells.slice(start,i)
      const flags=kind&&run.length*pitch>=2.52&&footway(run,edges)
      if(flags){
        const {p,box}=flags
        if(!hits(box,pad(tile.box,.22)))continue
        // Retain one polygon for the entire run. No per-stone payload
        // crosses the worker boundary or enters the physical road graph.
        tile.shireWalks??=[]
        tile.shireWalks.push({p,box,kind:'area'})
      }
      draw(edges,run,flags)
    }
  }
}
