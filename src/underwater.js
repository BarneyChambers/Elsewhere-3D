import {BufferAttribute,BufferGeometry,Mesh,ShaderMaterial,DoubleSide} from 'three'
import {GRID,SIZE,HALF,clamp,surface} from './geo.js'
import {riverDepth} from './riverbed.js'
import {marineBed} from './seafloor.js'
import {surveyBand,surveyedColumn} from './waterscapes.js'
import {columnDepth,vertexColumns,wetVertex} from './water-columns.js'
import {sampleWaves} from './waves.js'

const stride=GRID+1,pitch=SIZE/GRID
// Resolve the three moving vertices under the lens. A continuous point
// sample can differ from their interpolated height over a short crest.
export function lensDepth(g,p,y,probe={},corner=[0,0]){
  const tile=g.space.get(p)
  if(!tile?.heights)return 0
  if(!tile.seafloor&&!tile.riverDepth&&!tile.waterColumns)return 0
  const band=surveyBand(tile,p)
  if(band&&band!==2)return 0
  const survey=band===2&&surveyedColumn(tile,p)
  const river=survey?0:riverDepth(tile,p)
  const level=survey?survey.kind==='sea'?0:surface(tile.heights,tile.origin,...p):
    river>0?surface(tile.heights,tile.origin,...p)+river:0
  if(y>level+1.75)return 0
  const bed=survey?level-survey.depth:river>0?level-river:marineBed(tile,p)
  if(bed==null||y<bed-.02)return 0
  const kind=survey?survey.kind:river>0?(tile.riverFlow?'river':'lake'):'sea'
  const columns=survey&&vertexColumns(tile)
  const x=clamp((p[0]-tile.origin[0]+HALF)/pitch,0,GRID-.00001)
  const z=clamp((p[1]-tile.origin[1]+HALF)/pitch,0,GRID-.00001)
  const i=Math.floor(x),j=Math.floor(z),dx=x-i,dz=z-j
  let h=level
  const add=(a,b,w)=>{
    const k=a+b*stride
    const depth=columns?columnDepth(wetVertex(columns,k)):river>0?tile.riverDepth[k]:-tile.seafloor[k]
    if(!(depth>0)||kind==='sea'&&Math.abs(tile.heights[k])>=.07)return
    corner[0]=tile.origin[0]-HALF+a*pitch
    corner[1]=tile.origin[1]-HALF+b*pitch
    h+=w*sampleWaves(g,corner,depth,kind,probe).height
  }
  if(dx+dz<=1){
    add(i,j,1-dx-dz);add(i+1,j,dx);add(i,j+1,dz)
  }else{
    add(i+1,j+1,dx+dz-1);add(i+1,j,1-dz);add(i,j+1,1-dx)
  }
  probe.inland=kind!=='sea'
  return Math.max(0,h-y)
}

// Most of the time the opaque top of each water column is all we draw.
// Swimming cameras and free flight below the surface can see the measured
// floor. Reuse the exact worker triangles, including their NW diagonals.
export function floorGeometry(tile){
  const {heights,seafloor,riverDepth}=tile
  const columns=vertexColumns(tile)
  if(!seafloor&&!riverDepth&&!columns)return null
  const count=stride*stride,position=new Float32Array(count*3),column=new Float32Array(count)
  const indices=new Uint16Array(GRID*GRID*6)
  let n=0
  for(let j=0,k=0;j<=GRID;j++)for(let i=0;i<=GRID;i++,k++){
    const sea=seafloor?.[k]<0
    const measured=columnDepth(wetVertex(columns,k))
    position[3*k]=i*pitch-HALF
    position[3*k+1]=measured?heights[k]-measured:sea?seafloor[k]:heights[k]
    position[3*k+2]=j*pitch-HALF
    column[k]=measured||(sea?-seafloor[k]:Math.max(0,riverDepth?.[k]||0))
  }
  const face=(a,b,c)=>{
    if(!column[a]&&!column[b]&&!column[c])return
    if(!columns&&(!column[a]||!column[b]||!column[c])&&!(seafloor?.[a]<0||seafloor?.[b]<0||seafloor?.[c]<0))return
    indices[n++]=a;indices[n++]=b;indices[n++]=c
  }
  for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){
    const k=j*stride+i
    face(k,k+stride,k+1);face(k+1,k+stride,k+stride+1)
  }
  if(!n)return null
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(position,3))
  geometry.setAttribute('column',new BufferAttribute(column,1))
  geometry.setIndex(new BufferAttribute(indices.subarray(0,n),1))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

const vertexShader=`
attribute float column;
varying vec3 p,n;
varying float depth;
void main(){
  p=(modelMatrix*vec4(position,1.)).xyz;
  n=normal;
  depth=column;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`
const fragmentShader=`
uniform highp sampler2DArray book;
uniform sampler2D cloud;
uniform vec2 shift;
uniform vec3 sun,tintSun;
uniform float day,directSun,time;
uniform int quality;
varying vec3 p,n;
varying float depth;
vec3 flow(vec2 s){
  return textureLod(cloud,(s+.5)/256.,0.).rgb;
}
void main(){
  vec2 uv=p.xz+shift;
  vec3 face=normalize(n);
  float light=max(.0,dot(face,sun));
  vec3 gravel=texture(book,vec3(uv*.5,4.)).rgb;
  vec3 rock=flow(uv*.25);
  float silt=smoothstep(.38,.85,.72*rock.r+.28*rock.g+.34*(1.-face.y));
  vec3 bed=mix(vec3(.748,.635,.444),vec3(.387,.431,.319),silt);
  bed*=.71+gravel*.48+.14*rock.b;
  float range=length(cameraPosition-p);
  if(quality>0&&depth<19.&&range<39.){
    vec3 strip=flow(uv*.75+time*vec2(.35,.29));
    vec3 filament=flow(uv*2.5+.68*strip.rg+time*vec2(.04,.12));
    float line=1.-smoothstep(.011,.132,abs(filament.r-filament.g));
    bed+=vec3(.192,.265,.189)*line*(1.-smoothstep(3.,19.,depth))*(1.-smoothstep(16.,39.,range));
  }
  vec3 radiance=vec3(.045,.12,.14)+day*vec3(.135,.31,.335);
  radiance+=tintSun*light*directSun*exp(-vec3(.304,.113,.098)*depth);
  gl_FragColor=vec4(bed*radiance,1.);
}
`

// At most four 128 m sectors intersect a 116 m viewing square. Keep their
// buffers for short waterline crossings and release them on sector eviction.
export class Underwater{
  constructor(){
    this.surfaces=new Map()
    this.probe={}
    this.p=[0,0]
    this.corner=[0,0]
    this.dry=0
  }
  drop(tile){
    const mesh=this.surfaces.get(tile)
    if(!mesh)return
    mesh.removeFromParent()
    mesh.geometry.dispose()
    this.surfaces.delete(tile)
  }
  clear(){
    for(const tile of this.surfaces.keys())this.drop(tile)
    this.material?.dispose()
    this.material=null
    this.dry=0
  }
  update(view,g){
    const {origin,uniforms:u,cam,scene}=view
    this.p[0]=cam.position.x+origin[0]
    this.p[1]=cam.position.z+origin[1]
    const depth=lensDepth(g,this.p,cam.position.y,this.probe,this.corner)
    const coverage=clamp(depth/.096)
    u.immersion.value.set(coverage,depth,this.probe.inland?1:0,u.day.value)
    if(!depth){
      if(this.surfaces.size){
        if(this.dry++>90)this.clear()
        else for(const mesh of this.surfaces.values())mesh.visible=false
      }
      return
    }
    this.dry=0
    if(view.screen?.waterRay){
      view.screen.waterRay.value.copy(cam.matrixWorld).setPosition(0,0,0).multiply(cam.projectionMatrixInverse)
      view.screen.lensXZ.value.set(this.p[0]%1024,this.p[1]%1024)
    }
    if(coverage>.52)view.particles.visible=false
    for(const mesh of this.surfaces.values())mesh.visible=false
    for(const {d} of view.tiles.values()){
      const x=d.origin[0]-this.p[0],z=d.origin[1]-this.p[1]
      if(Math.max(Math.abs(x),Math.abs(z))>HALF+58)continue
      let mesh=this.surfaces.get(d)
      if(!mesh){
        const floor=floorGeometry(d)
        if(!floor)continue
        this.material??=new ShaderMaterial({uniforms:u,vertexShader,fragmentShader,side:DoubleSide})
        mesh=new Mesh(floor,this.material)
        this.surfaces.set(d,mesh)
        scene.add(mesh)
      }
      mesh.visible=true
      mesh.position.set(d.origin[0]-origin[0],0,d.origin[1]-origin[1])
    }
    for(const [tile,mesh] of this.surfaces)if(!mesh.visible)this.drop(tile)
  }
}

// Resolve a moving Snell window on the underside. Beyond the critical
// angle the underside reflects the water surrounding the viewer.
export const belowSurface=`
  if(immersion.x>.0&&m==5&&!gl_FrontFacing){
    vec3 through=refract(ray,n,1.3333);
    float column=river?max(.0,vc.r*8.25-1.5):riverBank.z;
    float run=column/max(.076,-reflected.y);
    vec2 contact=worldXZ+reflected.xz*min(run,46.);
    vec3 mirrorBed=waterNoise(contact*.5+n.xz*1.71);
    vec3 rays=waterNoise(contact*1.25+time*vec2(.35,.19)+mirrorBed.rg);
    float silver=1.-smoothstep(.047,.27,abs(rays.x-rays.y));
    vec3 floorTint=mix(vec3(.24,.351,.232),vec3(.047,.227,.237),mirrorBed.b);
    floorTint+=vec3(.161,.177,.154)*silver*directSun;
    vec3 glow=vec3(.036,.203,.227)*(.16+.84*day);
    glow=mix(glow,floorTint*day,exp(-.088*run));
    glow*=.87+.38*rays.b+.34*abs(n.x);
    vec3 scattered=vec3(.077,.31,.313)*(.14+.86*day);
    if(dot(through,through)>.01){
      float window=smoothstep(.0,.24,through.y);
      glow=mix(glow,skyBase(through)*vec3(.73,.975,1.),window);
    }
    col=mix(col,mix(glow,scattered,.15+.74*bubbles),immersion.x);
  }
`

// Apply the same path attenuation to the bed, objects, hulls, sky and
// swimmers. Distance is the scene depth before the final film response.
export const underwaterLight=`
uniform mat4 waterRay;
uniform vec2 lensXZ;
uniform vec3 sunDir;
uniform float solarPower,waterSeconds;
uniform sampler2D lightNoise;
float shafts(vec3 ray,float depth,float path){
  if(quality==0||solarPower<.023||depth>50.)return 0.;
  // Trace back towards the refracted sun. Narrow bright channels on
  // the free surface carry further than the light under the troughs.
  vec2 sunAxis=.75*sunDir.xz;
  sunAxis/=sqrt(1.-dot(sunAxis,sunAxis));
  float energy=0.;
  float lengthRay=min(path,14.);
  vec2 drift=vec2(.118,.164)*waterSeconds;
  for(int i=0;i<4;i++){
    float d=lengthRay*(float(i)+.46)*.25;
    float h=depth-ray.y*d;
    vec2 p=lensXZ+ray.xz*d+sunAxis*h;
    vec2 s=textureLod(lightNoise,(p*.5+drift)/256.,0.).rg;
    float stripe=1.-smoothstep(.03,.214,abs(s.x-s.y));
    energy+=stripe*max(.0,1.-.057*d)*step(.0,h);
  }
  return solarPower*energy*.25*(1.-exp(-.31*lengthRay))*exp(-.058*depth);
}
`
export const underwaterColour=`
 if(immersion.x>.0){
   float column=immersion.y;
   float fresh=immersion.z;
   float light=immersion.w;
   float attenuation=mix(1.,2.8,fresh);
   vec3 hazy=mix(vec3(.019,.179,.221),vec3(.057,.141,.119),fresh);
   vec3 local=(waterRay*vec4(st*2.-1.,.5,1.)).xyz;
   float path=center*length(local);
   vec3 transmittance=exp(-vec3(.184,.084,.073)*path*attenuation);
   float down=exp(-.044*column);
   vec3 waterLight=mix(vec3(.009,.022,.041),hazy,down*(.18+.82*light));
   vec3 body=c*mix(vec3(.146),vec3(1.),exp(-vec3(.116,.045,.033)*column));
   vec3 underwater=mix(waterLight,body,transmittance);
   float glow=shafts(normalize(local),column,path);
   underwater+=vec3(.146,.237,.201)*glow;
   c=mix(c,underwater,immersion.x);
 }
`
