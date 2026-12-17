import {normal,scale} from './geo.js'
import {T} from './mesh.js'

// Two bowed pieces of cloth sewn around a pinched edge. Local u and v
// follow the weave across each face, including on tilted loose cushions.
export function throwPillow(g,x,z,b,w,h,cloth,yaw,roll,lean,print=0){
  const {m}=g,first=m.n,a=g.axis(yaw),s=normal(a)
  const co=Math.cos(lean),sn=Math.sin(lean),C=Math.cos(roll),S=Math.sin(roll)
  const apex=Math.min(.115,w*.292,h*.32)
  const sweep=(x,y,z)=>{
    const along=x*C-y*S,up=x*S+y*C,deep=z*co-up*sn
    return [along*a[0]+deep*s[0],up*co+z*sn,along*a[1]+deep*s[1]]
  }
  const p=g.pt(x,z,b+h*.477)
  const N=m.lightDetail?4:6,row=N+1,side=row*row
  for(const hand of [1,-1]){
    const start=m.n
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
      const u=2*i/N-1,v=2*j/N-1
      const rim=i===0||j===0||i===N||j===N
      const dome=Math.max(0,(1-u*u)*(1-v*v))
      const puff=apex*Math.pow(dome,.57)
      const ripple=.006*Math.sin(9*u+v*4)*Math.abs(v)*dome
      const X=w*.5*u*(.954+v*v*.046)
      const Y=h*.5*v*(.966+u*u*.034)
      const Z=hand*(.008+puff+ripple)
      const d=sweep(X,Y,Z)
      const nx=u*(1-v*v+.19)*apex*4/w,ny=v*(1-u*u+.19)*apex*4/h
      const nz=hand*(rim?.214:.57+Math.sqrt(dome)*.49)
      const len=Math.hypot(nx,ny,nz)
      const n=sweep(nx/len,ny/len,nz/len)
      const motif=hand>0?print:0
      const color=rim?scale(cloth,.72):j===1?scale(cloth,.875):cloth
      m.vertex([p[0]+d[0],p[1]+d[1],p[2]+d[2]],n,i/N+motif*2,j/N,
        motif?T.needlework:T.knit,color)
      if(i&&j){
        const k=start+j*row+i
        if(hand===1)m.indices.push(k-row-1,k-row,k,k,k-1,k-row-1)
        else m.indices.push(k-row-1,k-1,k,k,k-row,k-row-1)
      }
    }
  }
  const join=(i,j)=>m.indices.push(i,i+side,j+side,j+side,j,i)
  for(let i=0;i<N;i++){
    join(first+i,first+i+1)
    join(first+side-1-i,first+side-2-i)
    join(first+(i+1)*row,first+i*row)
    join(first+i*row+N,first+(i+1)*row+N)
  }
  m.observe?.(first,'throwPillow')
}

// Original stitched designs. Put the artwork on the curved cloth itself
// so that the pattern cannot float above it or sink into the filling.
export const needlework=`
  int motif=int(floor(st.x*.5));
  vec2 pad=vec2(st.x-float(motif)*2.,st.y)-.5;
  vec2 cell=floor((pad+.5)*vec2(10.,10.));
  vec3 thread=vec3(.035,.046,.085);
  float stitch=.942+.058*cos(pad.y*212.);
  if(motif==1){
    if(mod(cell.x+cell.y,2.)>.5)albedo=thread;
  }else if(motif==2){
    float strip=step(.16,pad.y+.5)*step(pad.y,.348);
    float x=floor((pad.y+.5)*10.)*.047;
    if(strip>0.&&abs(pad.x-x+.246)<.087||abs(pad.y)<.056&&abs(pad.x)<.212)albedo=thread;
  }else if(motif==3){
    vec2 button=abs((pad-vec2(-.254,0.))*vec2(2.,1.));
    bool crossKey=max(button.x,button.y)<.188&&min(button.x,button.y)<.061;
    if(abs(pad.x)<.426&&abs(pad.y)<.325&&!crossKey){
      albedo=thread;
      if(abs(pad.x)<.092&&abs(pad.y+.091)<.031)albedo=vec3(.66,.604,.51);
      vec2 dotXY=vec2((abs(pad.x-.261)-.066)*2.,pad.y+.048);
      if(pad.x>.119&&dot(dotXY,dotXY)<.0097)albedo=vec3(.81,.071,.081);
    }
  }else{
    float stepLine=abs(fract((pad.x+.5)*3.)-.5);
    float stitchRow=fract((pad.y+.5)*4.+stepLine);
    if(stitchRow<.22)albedo=mix(thread,albedo,.18);
    if(stitchRow>.78)albedo=mix(albedo,vec3(.91,.712,.37),.79);
  }
  albedo*=stitch;
`
