// A panelled baseball cap. The visor inherits the same head anchors as
// the band, so a high nose or a broad brow cannot bend the peak.
export function baseballCap(base){
  const rows=[],faces=[],uv=[],zones=[]
  const skull=[]
  for(let i=0;i<13380;i++)if(base[i][1]>7.53)skull.push(i)
  const scale=[5399,11998,.148,791,881,.23298,962,5320,.19221]
  function anchor(x,y,z){
    const dist=[Infinity,Infinity,Infinity],ids=[0,0,0]
    for(const i of skull){
      const p=base[i],d=(p[0]-x)**2+(p[1]-y)**2+(p[2]-z)**2
      if(d>=dist[2])continue
      let j=2
      while(j>0&&d<dist[j-1]){
        dist[j]=dist[j-1];ids[j]=ids[j-1];j--
      }
      dist[j]=d;ids[j]=i
    }
    const weights=dist.map(v=>1/(v+.00045)),sum=weights[0]+weights[1]+weights[2]
    return [...ids,...weights.map(w=>w/sum)]
  }
  function point(x,y,z,tone,bind=anchor(x,y,z)){
    const [a,b,c,u,v,w]=bind
    const index=rows.length
    const offset=[x,y,z].map((k,d)=>k-u*base[a][d]-v*base[b][d]-w*base[c][d])
    rows.push([...bind,...offset])
    zones.push(tone)
    uv.push([.5+x*.43,.3+(y-7.66)*.31+.092*z])
    return [index,index]
  }
  function bridge(a,b,closed=true){
    for(let i=0;i<a.length-(closed?0:1);i++){
      const j=(i+1)%a.length
      faces.push([a[i],a[j],b[j],b[i]])
    }
  }

  let prev,bandTop,bandBottom
  const sections=[[.972,-.01,112],[1.018,-.01,216],[1.028,.012,251],[1.028,.052,207],
    [1.019,.066,133],[1.016,.079,244],[1.017,.17,218],[1.009,.29,247],
    [.977,.43,245],[.924,.56,246],[.84,.685,251],[.718,.786,249],[.555,.864,249],
    [.37,.922,243],[.19,.947,245],[.071,.952,168],[.082,.971,210],[.064,.996,250]]
  for(const [radius,h,tone] of sections){
    const ring=[]
    for(let j=0;j<48;j++){
      const angle=2*Math.PI*j/48,z=Math.cos(angle),x=Math.sin(angle)
      const seam=j%8===0&&radius>.1&&h>.064
      const r=radius+(seam?.009:0)
      ring.push(point(.82*x*r,7.695+h+z*radius*.083,.557+z*r*1.048,seam?tone-38:tone))
    }
    if(h===.052){
      // Leave a front opening and reuse both rows in the visor. A second
      // floating strip would split away on a rounded or wide forehead.
      bandBottom=prev
      bandTop=ring
      bridge(prev.slice(8,41),ring.slice(8,41),false)
    }else if(prev)bridge(prev,ring)
    prev=ring
  }
  const center=point(0,8.709,.557,242)
  for(let j=0;j<prev.length;j++)faces.push([prev[j],prev[(j+1)%prev.length],center])

  const brim=[]
  for(let j=-8;j<=8;j++){
    const col=(48+j)%48,angle=2*Math.PI*j/48
    const x=.82*1.028*Math.sin(angle),cos=Math.cos(angle),s=x/.73
    const start=.557+cos*1.048*1.028,end=2.321-.286*s*s-.327*s**8
    const y=7.747+.083*cos*1.028,bind=rows[bandTop[col][0]].slice(0,6)
    const edges=[bandTop[col]]
    for(const [t,depth,tone] of [[.084,0,144],[.32,0,245],[.77,0,243],[.9,0,182],[.93,0,253],
      [.98,0,228],[1,-.009,238],[1,-.032,170],[.98,-.04,104],[.54,-.04,111],[.084,-.04,112]]){
      const side=x*(1+.042*t-.031*t**5)
      const dip=(.11+.16*s*s)*t+.067*t*t
      edges.push(point(side,y+depth-dip,start+(end-start)*t,tone,bind))
    }
    edges.push(bandBottom[col])
    if(brim.length)bridge(brim.at(-1),edges,false)
    brim.push(edges)
  }
  for(const [j,line] of [brim[0],brim.at(-1)].entries()){
    for(let k=1;k<line.length-1;k++){
      const face=[line[0],line[k],line[k+1]]
      faces.push(j?face.reverse():face)
    }
  }
  return {obj:{faces,uv},shape:{scale,rows,hide:[]},zone:i=>zones[i]}
}
