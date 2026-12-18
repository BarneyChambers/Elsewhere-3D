// A district is a pair of data files. This client neither generates missing
// detail nor needs the game runtime. All distances and positions are metres.
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])
const valid=(p,b)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
  p[0]>=b[0]-.001&&p[0]<=b[2]+.001&&p[1]>=b[1]-.001&&p[1]<=b[3]+.001
function expect(ok,reason){
  if(!ok)throw Error('District: '+reason)
}
function closest(p,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1]
  const at=((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)
  const t=Math.max(0,Math.min(1,at))
  const q=[a[0]+t*dx,a[1]+t*dy]
  return {p:q,t,gap:distance(p,q)}
}
function separation(f,p){
  if(f.kind==='point')return distance(p,f.p[0])
  let best=Infinity,covered=false
  const closed=f.kind==='area'
  for(const ring of [f.p,...f.holes||[]]){
    for(let j=closed?0:1;j<ring.length;j++){
      const a=ring.at(j-1),b=ring[j]
      best=Math.min(best,closest(p,a,b).gap)
      if(closed&&(a[1]>p[1])!==(b[1]>p[1])&&p[0]<a[0]+(p[1]-a[1])*(b[0]-a[0])/(b[1]-a[1]))
        covered=!covered
    }
  }
  return covered?0:best
}

function readStreets(graph,features,bounds){
  const {nodes,edges,turns}=graph
  expect(Array.isArray(nodes)&&Array.isArray(edges)&&graph.units==='m','expected a metre street file')
  const index=n=>Number.isInteger(n)&&n>=0&&n<nodes.length
  const links=nodes.map((node,i)=>{
    expect(node.id===i&&valid(node.p,bounds)&&Array.isArray(node.next),'invalid junction '+i)
    return []
  })
  const arcs=new Map()
  const key=(i,j,len,id)=>JSON.stringify([i,j,len,id])
  function add(a,b,e){
    links[a].push({to:b,edge:e})
    const k=key(a,b,e.metres,e.way)
    arcs.set(k,(arcs.get(k)||0)+1)
  }
  for(const e of edges){
    const {a,b,metres,seconds,way,oneway}=e
    const f=features.get(way)
    expect(index(a)&&index(b)&&a!==b&&f?.kind==='line'&&f.tags.highway,'disconnected edge '+way)
    expect(typeof oneway==='boolean'&&Number.isFinite(metres)&&metres>0&&Number.isFinite(seconds)&&seconds>0&&
      distance(nodes[a].p,nodes[b].p)<=metres+.00001,'invalid edge cost '+way)
    add(a,b,e)
    if(!oneway)add(b,a,e)
  }
  for(const node of nodes)for(const [to,len,way] of node.next){
    const k=key(node.id,to,len,way)
    const count=arcs.get(k)
    expect(count,'broken adjacency at '+node.id)
    if(count===1)arcs.delete(k)
    else arcs.set(k,count-1)
  }
  expect(!arcs.size,'incomplete street directions')
  const arrivals=new Map()
  if(turns){
    // An incoming edge can put the player in a restricted state at a
    // junction. The same place approached from elsewhere stays usable.
    const used=new Set()
    for(const [junction,approaches] of Object.entries(turns.arrivals)){
      const j=Number(junction)
      expect(index(j)&&String(j)===junction,'unknown junction')
      const bySource=new Map()
      arrivals.set(j,bySource)
      for(const [source,state] of Object.entries(approaches)){
        const i=Number(source)
        expect(index(i)&&String(i)===source&&links[i].some(a=>a.to===j),'unknown approach')
        const rule=turns.states[state-nodes.length]
        expect(Number.isInteger(state)&&!used.has(state)&&rule?.at===j&&rule.blocked.length&&
          rule.blocked.every(exit=>links[j].some(a=>a.to===exit)),'invalid turn')
        bySource.set(i,state)
        used.add(state)
      }
    }
    expect(used.size===turns.states.length,'lost turn restrictions')
  }
  return {nodes,edges,turns,links,arrivals}
}

// Ordered by travelled distance, keeping distinct arrivals at a restricted
// junction. A route may start or finish partway along a directed street.
function journey({nodes,edges,links,turns,arrivals},start,end,maxSnap){
  function project(p){
    let best
    for(const e of edges){
      if(e.level)continue
      const hit=closest(p,nodes[e.a].p,nodes[e.b].p)
      if(hit.gap<=maxSnap&&(!best||hit.gap<best.gap))best={...hit,e}
    }
    return best
  }
  const first=project(start),last=project(end)
  if(!first||!last)return null
  const queue=[],reached=new Map()
  let final
  function leg(prev,edge,fraction,p){
    const d=edge.metres*fraction
    return {p,previous:prev,way:d>1e-4?edge.way:null,metres:prev.metres+d,seconds:prev.seconds+edge.seconds*fraction}
  }
  function finish(prev,t){
    const done=leg(prev,last.e,t,last.p)
    if(!final||final.metres>done.metres)final=done
  }
  function arrive(prev,edge,from,to,part){
    const next=leg(prev,edge,part,nodes[to].p)
    const state=edge.metres*part>1e-4?(arrivals.get(to)?.get(from)??to):to
    if(next.metres>=(final?.metres??Infinity)||next.metres>=(reached.get(state)?.metres??Infinity))return
    const entry={...next,state,to}
    reached.set(state,entry)
    // Decreasing keys, so pop removes the cheapest live entry.
    let low=0,high=queue.length
    while(low<high){
      const mid=(low+high)>>>1
      if(queue[mid].metres<=entry.metres)high=mid
      else low=mid+1
    }
    queue.splice(low,0,entry)
  }
  const origin={p:first.p,metres:0,seconds:0}
  if(first.e===last.e&&(!first.e.oneway||first.t<=last.t))finish(origin,Math.abs(last.t-first.t))
  arrive(origin,first.e,first.e.a,first.e.b,1-first.t)
  if(!first.e.oneway||first.t*first.e.metres<=1e-4)arrive(origin,first.e,first.e.b,first.e.a,first.t)
  while(queue.length){
    const prev=queue.pop()
    if(prev.metres>=(final?.metres??Infinity))break
    if(reached.get(prev.state)!==prev)continue
    const blocked=prev.state<nodes.length?[]:turns.states[prev.state-nodes.length].blocked
    if(prev.to===last.e.a&&(last.t*last.e.metres<=1e-4||!blocked.includes(last.e.b)))finish(prev,last.t)
    if(prev.to===last.e.b&&((1-last.t)*last.e.metres<=1e-4||(!last.e.oneway&&!blocked.includes(last.e.a))))finish(prev,1-last.t)
    for(const {to,edge} of links[prev.to])if(!blocked.includes(to))arrive(prev,edge,prev.to,to,1)
  }
  if(!final)return null
  const ways=[],p=[],legs=[]
  for(let step=final;step;step=step.previous){
    const before=step.previous
    if(before&&before.seconds<step.seconds)legs.push({
      a:before.p.slice(),b:step.p.slice(),way:step.way,
      start:before.seconds,end:step.seconds,offset:before.metres,metres:step.metres-before.metres
    })
    if(step.way&&step.way!==ways.at(-1))ways.push(step.way)
    if(!p.length||distance(p.at(-1),step.p)>1e-5)p.push(step.p.slice())
  }
  return {p:p.reverse(),ways:ways.reverse(),legs:legs.reverse(),metres:final.metres,seconds:final.seconds,snap:[first.gap,last.gap]}
}

export function openDistrict(world,streets){
  const {bounds,seed,version,generatorId}=world
  expect(Array.isArray(bounds)&&bounds.length===4&&bounds.every(Number.isFinite)&&bounds[2]>bounds[0]&&
    bounds[3]>bounds[1]&&typeof seed==='string'&&typeof version==='string'&&/^[0-9a-f]{64}$/.test(generatorId),'invalid source')
  expect(streets.version===version&&streets.generatorId===generatorId&&streets.seed===seed&&
    JSON.stringify(bounds)===JSON.stringify(streets.bounds),'world and street files describe different districts')
  const features=new Map()
  for(const f of world.features){
    const minimum={point:1,line:2,area:3}[f.kind]
    expect(typeof f.id==='string'&&f.id&&!features.has(f.id)&&minimum&&f.p.length>=minimum&&
      (f.kind!=='point'||f.p.length===1)&&f.p.every(p=>valid(p,bounds))&&
      (f.holes||[]).every(h=>h.length>=3&&h.every(p=>valid(p,bounds)))&&
      f.tags&&typeof f.tags==='object','invalid or duplicate feature '+f.id)
    features.set(f.id,f)
  }
  const graph=readStreets(streets,features,bounds)
  return {
    seed,version,generatorId,bounds:bounds.slice(),size:features.size,
    feature:id=>features.get(id)??null,
    at(p,radius=10){
      if(!valid(p,bounds))return null
      let result=null
      for(const f of features.values()){
        const d=separation(f,p)
        if(d<=radius&&(d<radius||!result||result.kind==='area')){
          result=f
          radius=d
        }
      }
      return result
    },
    route(start,end,maxSnap=60){
      if(!valid(start,bounds)||!valid(end,bounds)||!Number.isFinite(maxSnap)||maxSnap<0)return null
      return journey(graph,start,end,maxSnap)
    }
  }
}
