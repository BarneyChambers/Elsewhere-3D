const bell=(x,r)=>Math.max(0,1-(x/r)**2)**2

// Apply local relief after fairing the broad contours. That pass otherwise
// smooths the lids and lip rolls into the cheek. Stay in the same eye-line
// frame as the atlas and leave the moving throat, temple and scalp intact.
export function sculptFace(b,f,grid){
  const origin=b.fit('Head',0,1640,0),unit=.57+.43*b.scale
  const width=grid[0].length
  for(let r=2;r<grid.length-2;r++){
    const row=grid[r],y=(b.points[row[0]].y-origin.y)/unit,u=y/f.length
    if(y>38)break
    for(let k=0;k<width;k++){
      if(Math.min(k,width-k)>18)continue
      const i=row[k],p=b.points[i],x=Math.abs(p.x-origin.x)/unit
      let depth=0,shade=1
      if(y> -22){
        // Round each cornea within the socket. Turn the outer third of
        // the globe forward, then tuck the lid under the brow bone.
        const dx=x-f.eyesApart,t=dx/f.eyeSpan
        const h=(y-f.tilt*t)/f.aperture
        const socket=bell(t,1.49),globe=bell(t,1.15)*bell(h,1.65)
        const fold=socket*bell(h-1.56+.55*t*t,.97)
        const trough=bell(t,1.42)*bell(h+1.9-.48*t*t,1.28)
        const brow=bell(t,1.8)*bell(y-f.brow-f.arch*(1-t*t),12)
        depth+=(2.81+.22*dx)*globe-1.9*fold-(1.08+.7*f.age)*trough+(.91+.21*f.ridge)*brow
        shade-=.049*fold+(.018+.067*f.age)*trough
      }
      if(y<0){
        // Broaden the lower tip into the wings and hollow the nostrils
        // on the underside. Keep the two ridges of the philtrum distinct.
        const a=x/f.nose
        const wing=bell(a-12,5.8)*bell(u+39,5.8)
        const nostril=bell(a-8.2,3.9)*bell(u+41.5,3.8)
        depth+=(1.72*bell(a-6,5.2)-1.51*bell(a,5.8))*bell(u+37,6.9)+
          2.54*wing-1.88*nostril-.95*bell(a-17,5)*bell(u+41,7)+
          (.72*bell(x-4.1,4)-.45*bell(x,3))*bell(u+51,6.4)
        const smile=bell(x-17+.39*(u+41),5.9)*bell(u+54,20)
        depth+=(1.22+.14*f.cheek)*bell(x-42,18)*bell(u+24,21)-(.61+.74*f.age)*smile
        shade-=.12*nostril+(.021+.049*f.age)*smile
      }
      if(u< -45){
        // Roll the vermilion either side of the moving mouth seam.
        const t=x/f.mouth,h=u+62.6-f.smile*t*t
        const bow=bell(t-.24,.31)
        const fullness=(.76+.19*f.lip)*bell(t,1.22)
        const crease=bell(t,1.13)*bell(h+13,6.2)
        depth+=fullness*((.93+.28*bow)*bell(h-4.7,6.1)+
          2.35*bell(h+6.2,7.4)-.49*bell(h,3.8))-.68*crease-
          .84*bell(t-1,.31)*bell(h,6)
        shade-=.056*crease
      }
      p.z+=unit*depth
      if(shade<1)for(let c=0;c<3;c++)b.color[i*3+c]*=shade
    }
  }
}

// Intersect a vertical pair of fitted contours where the moustache
// touches the lip. Interpolating the coarse skull misses the lip roll.
export function faceDepth(b,grid,x,y){
  const origin=b.fit('Head',0,1640,0),unit=.57+.43*b.scale
  x=origin.x+x*unit
  y=origin.y+y*unit
  const fraction=(x,a,d)=>Math.max(0,Math.min(1,(x-a)/(d-a)))
  let row=1
  while(row<grid.length-1&&b.points[grid[row][0]].y<y)row++
  const depth=line=>{
    let k=1
    while(b.points[line[k]].x<x&&b.points[line[k]].x<b.points[line[k+1]].x)k++
    const a=b.points[line[k-1]],d=b.points[line[k]]
    return a.z+(d.z-a.z)*fraction(x,a.x,d.x)
  }
  const low=grid[row-1],high=grid[row]
  const a=b.points[low[0]].y,d=b.points[high[0]].y
  const z=depth(low)
  return (z+(depth(high)-z)*fraction(y,a,d)-origin.z)/unit
}
