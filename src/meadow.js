import * as THREE from 'three'
import {frostField,buriedAt} from './frost.js'
import {coverSize} from './ground-cover.js'
import {fieldProfile} from './furrows.js'
import {lampField} from './lamp-field.js'
import {fasciaBeam} from './shop-light.js'
import {airPath} from './sky.js'
import {GRID,HALF,SIZE,clamp} from './geo.js'

// A draw submits runs of eight adjacent blade cells. Only a whole block
// known to be empty is removed. The vertex shader still decides the exact
// roots, species, snow, range and wind for every retained cell.
const block=8,highStep=SIZE/546,highReach=23
const maxRows=1+Math.ceil(highReach*2/highStep)
const maxRuns=Math.ceil((maxRows+block-1)/block)
const kinds=[1,2,10,12,17,18,19],density=.43
const minGreen=Math.floor(density*255)
const plantable=new Uint8Array(256)
// A normalized texture sample at a material boundary can round down.
for(const k of kinds)plantable.fill(1,k*8,k*8+9)
function grows(mask,size,stride,x,z,arid){
  // Include both neighbours of a boundary that float root jitter can reach.
  const left=Math.max(0,Math.floor(x*stride-.001)),right=Math.min(size,Math.ceil((x+1)*stride+.001))
  const bottom=Math.max(0,Math.floor(z*stride-.001)),top=Math.min(size,Math.ceil((z+1)*stride+.001))
  for(let j=bottom;j<top;j++){
    for(let k=(j*size+left)*4,end=(j*size+right)*4;k<end;k+=4){
      // Dry pioneers only use the unmodified natural sand ink. Keep
      // washes, salt flats, road shoulders and play areas out of the run.
      if(arid&&mask[k]===60&&mask[k+1]===195&&mask[k+2]===128&&mask[k+3]===255)return true
      if(!plantable[mask[k]]||mask[k+1]<minGreen)continue
      const band=mask[k+3],code=mask[k+2]
      if((band===0||band>=211&&band<255)&&code>=216||band===1&&code>24||band===2&&(code&7)>=4)continue
      return true
    }
  }
  return false
}

class GrassRuns{
  constructor(d,arid){
    this.arid=arid
    this.mask=d.mask
    this.maskSize=Math.sqrt(d.mask.length/4)
    this.frustum=new THREE.Frustum()
    this.matrix=new THREE.Matrix4()
    this.row=new Uint16Array(maxRuns)
    // The high preset spans at most 198 rows and 26 runs on each row.
    this.attribute=new THREE.InstancedBufferAttribute(new Uint16Array(maxRuns*maxRows*2),2,false,block).setUsage(THREE.DynamicDrawUsage)
    let min=Infinity,max=-Infinity
    for(const h of d.heights){min=Math.min(min,h);max=Math.max(max,h)}
    this.low=min-.25;this.high=max+1.25
  }
  select(mesh,camera,bounds,observer,wind,rain){
    const {l,b,cols,rows,step,reach}=bounds
    const width=step*block,side=Math.ceil(SIZE/width),stride=width*this.maskSize/SIZE
    if(this.step!==step){
      this.step=step
      // Cache block occupancy lazily. Zero is unknown, one is bare and two may grow.
      this.occupancy=new Uint8Array(side*side)
    }
    const {occupancy,row,frustum,matrix,attribute}=this,data=attribute.array
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld))
    // Maximum height is .956 m. Include the start offset, width, bend,
    // pressure and live wind before testing a block against the camera.
    const pad=1.2+.11*Math.abs(rain)+.033*Math.max(Math.abs(wind.x),Math.abs(wind.y))
    const limit=(reach+.001)**2,right=l+cols,top=b+rows
    let n=0,changed=false
    for(let j=Math.floor(b/block);j*block<top;j++){
      const z=j*width-HALF,dz=Math.max(z-observer.z,observer.z-z-width,0)
      if(dz*dz>limit)continue
      // At a fixed z, distance and each camera plane restrict the run
      // starts to an interval. Use each padded box's furthest corner.
      const dx=Math.sqrt(limit-dz*dz),center=observer.x+HALF
      let first=Math.max(Math.floor(l/block),Math.ceil((center-dx)/width)-1)
      let last=Math.min(Math.floor((right-1)/block),Math.floor((center+dx)/width))
      for(let f=0;f<6&&first<=last;f++){
        const plane=frustum.planes[f],n=plane.normal
        const d=plane.constant+n.y*(n.y<0?this.low:this.high)+n.z*(n.z<0?z-pad:z+width+pad)
        if(n.x>0)first=Math.max(first,Math.ceil((HALF-pad-d/n.x)/width)-1)
        else if(n.x<0)last=Math.min(last,Math.floor((HALF+pad-d/n.x)/width))
        else if(d<0)last=-1
      }
      let count=0
      for(let i=first;i<=last;i++){
        const k=i+j*side
        if(!occupancy[k])occupancy[k]=grows(this.mask,this.maskSize,stride,i,j,this.arid)?2:1
        if(occupancy[k]===2)row[count++]=i*block
      }
      // Emit the original row-major order across blocks, including seams.
      const end=Math.min(top,(j+1)*block)
      for(let y=Math.max(b,j*block);y<end;y++)for(let i=0;i<count;i++){
        const x=row[i]
        if(data[n]!==x||data[n+1]!==y)changed=true
        data[n++]=x;data[n++]=y
      }
    }
    const instances=n/2*block
    if(changed||instances>mesh.geometry.instanceCount){
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0,n)
      attribute.needsUpdate=true
    }
    mesh.geometry.instanceCount=instances
  }
}

const vertex=fieldProfile+`
uniform sampler2D splat,heights,cloud,weatherField,habitat,sedimentMap;
uniform vec4 sward;
varying vec3 bladeKey,bladeLight,bladeAir;
uniform vec4 patchGrid;
attribute vec2 rowStart;
uniform vec3 observer,bladeFade;
uniform vec2 salt;
uniform vec2 windVelocity,deck;
uniform vec4 cloudUV;
uniform float flash,skyCover,directSun;
uniform float time,rain,day,stepWeight,powder,lightOn;
uniform vec4 pools[6],paintLight[6],lampBounds[6];
uniform vec3 lampOrigin,lampAxis;
${lampField}
uniform vec2 shift;
${frostField}
uniform mat4 lightMatrix;
uniform vec3 sun,tintSun,groundFill,skyFill,horizon;
uniform float moonlight,twilight,fog,flight,mistLevel;
${airPath}
${fasciaBeam}
varying vec3 blade;
varying vec2 leaf;
varying float keepTint;
vec3 hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.xxy+q.yzz)*q.zyx);
}
float ground(vec2 p){
 vec2 f=clamp((p+64.)*.5,0.,63.99999);
 ivec2 ij=ivec2(f);
 f=fract(f);
 float b=texelFetch(heights,ij+ivec2(1,0),0).r;
 float c=texelFetch(heights,ij+ivec2(0,1),0).r;
 float a=texelFetch(heights,ij,0).r;
 float d=texelFetch(heights,ij+ivec2(1),0).r;
 float nearCorner=a+(b-a)*f.x+(c-a)*f.y;
 float farCorner=d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);
 return f.x+f.y<1.?nearCorner:farCorner;
}
// Match the falloffs of the lit terrain at each bend in the tuft. A soft
// wrap term replaces the soil's normal, with no per-pixel light loop.
vec3 localLight(vec3 p){
 vec3 glow=vec3(0.);
 for(int j=0;j<6;j++){
   if(pools[j].w<=.0||paintLight[j].w<.0)continue;
   vec3 v=pools[j].xyz-p;
   float fall=max(0.,1.-dot(v,v)*.0094);
   if(fall==.0)continue;
   float beam=paintLight[j].w>3.?1.19*fasciaBeam(v,lampBounds[j]):.684*fall;
   glow+=paintLight[j].rgb*(fall*beam*pools[j].w);
 }
 if(lightOn>0.){
   vec3 v=p-lampOrigin;
   float range2=dot(v,v);
   float lit=smoothstep(.829,.968,dot(lampAxis,v)*inversesqrt(max(.0001,range2)));
   glow+=vec3(1.,.93,.74)*(lit*lightOn*.632*min(1.8,21./(2.+range2*.42)));
 }
 if(beams.w>.5){
   vec3 v=p-beams.xyz;
   float ahead=dot(v,beamDirection);
   if(ahead>.031&&ahead<beamReach()){
     vec2 spread=beamProfile(v,ahead);
     float cone=1.-smoothstep(.031,1.15,dot(spread,spread));
     glow+=vec3(1.,.923,.715)*(cone*smoothstep(.0,1.45,ahead)*(.43+.144*beams.w)*(1.-day*.51));
   }
 }
 if(sideLamp.w>.5){
   vec3 off=p-sideLamp.xyz;
   if(dot(off,off)<33.)glow+=markerWash(off,vec3(.41),vec3(0.),0.);
 }
 if(any(greaterThan(rearLamps,vec4(.0)))){
   glow+=rearWash(p,vec3(.41),vec3(0.),0.);
 }
 return glow;
}
void main(){
 bladeKey=bladeLight=blade=bladeAir=vec3(0.);leaf=vec2(0.);keepTint=0.;
 vec2 cell=rowStart+vec2(gl_InstanceID%${block},0);
 gl_Position=vec4(2.,2.,2.,1.);
 if(cell.x<patchGrid.x||cell.x>=patchGrid.z)return;
 vec3 r=hash(cell+salt);
 vec2 root=(cell+r.xy)*patchGrid.w-64.;
 vec2 delta=root-observer.xz;
 float range=length(delta);
 // Give each root a stable interval. A whole tuft shrinks together,
 // without all the neighbours reaching zero at the same distance.
 float endRange=bladeFade.y+bladeFade.z*fract(r.x*7.19+r.y*13.73);
 if(range>=endRange)return;
 ivec2 size=textureSize(splat,0);
 vec4 cover=texelFetch(splat,clamp(ivec2((root/128.+.5)*vec2(size)),ivec2(0),size-1),0);
 float band=round(cover.a*255.);
 // Fractional geological exposure preserves the original turf colour,
 // but roots need actual soil. Taper density in the uncovered margin.
 float rock=(band==0.||band>=211.&&band<255.)?smoothstep(.095,216./255.,cover.b):
            band==1.&&cover.b>.094?1.:
            band==2.?smoothstep(.0,4.,mod(round(cover.b*255.),8.)):0.;
 if(rock>=1.||r.z<rock)return;
 int kind=int(floor(cover.r*255./8.));
 bool sand=sward.y>.5&&kind==7&&band==255.&&all(equal(round(cover.rgb*255.),vec3(60.,195.,128.)));
 if(!sand&&(cover.g<${density} || !(${kinds.map(k=>'kind=='+k).join('||')})))return;
 vec2 mapXZ=root+modelMatrix[3].xz+shift;
 // Keep the dark grooves visible through the short, dry crop remains.
 int code=int(round(cover.b*255.));
 bool swath=kind==1&&band==255.&&code>=132&&code<140;
 bool farm=kind==10&&band==255.&&code>=112&&code<128;
 if(kind==10&&furrow(mapXZ,farm?code:128)<(farm?.18:.4)+.22*r.y)return;
 vec3 soil=kind==19?textureLod(habitat,(root*.5+32.5)/65.,0.).rgb:vec3(.5,0.,0.);
 float zone=sand?0.:kind==19?soil.r*255./64.:2.;
 float growth=smoothstep(1.,2.,zone);
 bool natural=sward.x>.5&&!farm&&!swath&&(kind==1||kind==2||kind==18||kind==19||sand);
 float pioneers=sand?1.:kind==19&&sward.y>.5?(1.-smoothstep(.0,.95,zone))*(1.-min(1.,soil.g+soil.b)):0.;
 if(growth+pioneers<=.0)return;
 vec2 xz=root+salt;
 float patchy=textureLod(cloud,xz*.00096,0.).r*.69+textureLod(cloud,xz*.005,0.).g*.31;
 float tuft=smoothstep(.26,.711,patchy);
 float parched=0.,shelter=.5;
 if(natural){
   // Use exactly the weathering samples that tint the ground. All
   // channels are continuous at a sector boundary, including the halo.
   vec4 field=textureLod(sedimentMap,(root/16.+4.5)/9.,0.);
   shelter=smoothstep(.1,.9,field.b+.8*field.r);
   parched=max(sward.w,field.a)*(.97-.72*field.r);
   growth*=mix(.67,1.04,shelter)*(1.-.39*parched);
   if(pioneers>.0){
     float gravel=smoothstep(.071,.37,field.g)*(1.-smoothstep(.61,.95,field.g));
     float seeds=smoothstep(.36,.92,tuft*.76+shelter*.51);
     // Discrete clumps with much shorter and more widely spaced roots
     // on sand. Match area per plant in mixed and single-cover sectors.
     growth+=pioneers*min(1.,4.*patchGrid.w*patchGrid.w)*gravel*(.026+.51*seeds);
   }
 }
 if(r.z>(.427+.606*tuft)*growth)return;
 if(position.z>1.5&&tuft<.20&&kind!=10)return;
 float ice=0.;
 if(powder>.023){
   ice=settled(powder,snowDrift(mapXZ),0.);
   // Compress first and then hide buried blades. Use the root's stable
   // random number so no new patch follows the player or the car.
   if(r.z>1.-ice*.967||r.x<smoothstep(.41,${buriedAt},powder))return;
 }
 float id=position.z,h=position.y;
 leaf=vec2(position.x*.5+.5,h);
 float lean=r.y*6.283+id*2.4;
 vec2 across=vec2(cos(lean),sin(lean)),perp=vec2(-across.y,across.x);
 vec2 sway=vec2(sin(time*1.7+xz.x*.84+xz.y*.691),cos(time*2.3-xz.x*.49));
 float scale=1.-smoothstep(endRange-bladeFade.x,endRange,range);
 float height=(.113+.082*patchy+.113*tuft+.103*r.x)*(.822+.305*sin(id*7.1+r.z*4.));
 if(kind==10)height=.078+.064*r.x;
 if(farm)height+=(.072+.277*tuft)*(.74+.37*r.y);
 if(kind==18)height*=1.66;
 if(kind==19)height*=mix((.32+.68*growth)*(1.+.66*smoothstep(3.,3.95,zone)),1.,pioneers);
 if(natural)height*=mix(.56+.31*sward.z+.29*shelter,(.51+.52*shelter)*(.63+1.17*fract(19.43*r.y)),pioneers);
 if(kind==12)height*=.35;
 if(swath)height*=code<136?.303:.71+.31*tuft;
 float pressure=(1.-smoothstep(.12,.66,range))*stepWeight;
 height*=scale*(1.-.78*pressure)*(1.-.803*ice);
 vec2 site=root+across*mix(.071,.014+.015*r.x,pioneers);
 float y=ground(site)-.019-.025*r.z-.011*position.x*scale*sin(7.*id+cell.x);
 float width=kind==10?.075+.053*r.z:mix(.149+.121*r.z,.072+.53*height,pioneers);
 vec2 offset=across*width*position.x*scale*(1.-ice*.38)*(.71+.29*h);
 offset+=h*h*height*(perp*(.19+.32*r.y+.54*pioneers)+sway*(.091+.102*rain));
 offset+=h*h*height*windVelocity*(.023+.009*sway.x);
 offset+=.087*h*pressure*delta/max(.05,range);
 vec3 p=(modelMatrix*vec4(site.x+offset.x,y+h*height,site.y+offset.y,1.)).xyz;
 float light=1.;
 vec4 s=lightMatrix*vec4(p+vec3(0.,.075,0.),1.);
 vec3 uv=s.xyz*.5+.5;
 if(directSun>.012){
   bladeLight=vec3(uv.xy,uv.z-.00031);
   vec2 q=p.xz+sun.xz*((deck.x-p.y)/max(.071,sun.y+.071));
   float density=textureLod(weatherField,q/8192.+cloudUV.xy,1.25).r;
   light*=1.-.67*smoothstep(-.137,.113,density*.682+.196-mix(.708,.242,skyCover));
 }
 vec3 green=mix(vec3(.222,.273,.156),vec3(.437,.487,.275),tuft);
 vec3 straw=mix(vec3(.351,.318,.212),vec3(.491,.444,.284),r.y);
 float wilt=smoothstep(.51,1.,r.x*.36+r.y*.25+(1.-tuft)*.49);
 if(kind==2)wilt=.55+.23*r.z+.18*(1.-tuft);
 if(kind==19)wilt=mix(.96,mix(wilt,.57+.21*r.z,1.-smoothstep(.0,1.,abs(zone-3.))),growth);
 if(natural){
   green*=mix(vec3(.87,1.,1.04),vec3(1.04,.95,.79),parched);
   straw*=mix(vec3(.97,.92,.89),vec3(1.34,1.14,.94),parched);
   wilt=mix(wilt,1.,parched*(.62+.33*(1.-shelter)));
 }
 vec3 dye=kind==10?straw*vec3(.88,.79,.74):mix(green,straw,wilt);
 if(farm)dye=code<120?mix(straw,vec3(.83,.692,.303),h*tuft):mix(green,vec3(.64,.713,.227),h*tuft);
 if(swath)dye=mix(green*vec3(.932,1.13,.831),straw,code<136?.057:wilt*(.28+.15*float(code-136)));
 keepTint=kind==10?1.:max(ice,parched);
 if(pioneers>.0)dye=mix(dye,mix(vec3(.322,.337,.236),vec3(.677,.529,.329),fract(r.x*7.21)),pioneers*.77);
 if(kind==17&&r.x>.74&&h>.81)dye=vec3(.71,.48,.16);
 dye=mix(dye,vec3(.73,.807,.881),ice*.96);
 float ao=mix(.683,1.109,h)*cover.g*1.29;
 // Leaf tips face the sky. The lower stalk picks up more light from
 // wet soil or snow. Preserve the warmer midday colour of dry grass.
 vec3 ambient=mix(groundFill,skyFill,.61+.19*h);
 ambient*=mix(vec3(1.),vec3(1.225,1.145,.922),day);
 ambient+=vec3(.083,.126,.191)*moonlight*(.38+.62*h);
 vec3 ray=p-cameraPosition;
 float distance3D=length(ray);
 float visibility=worldVisibility(length(ray.xz),distance3D,ray.y);
 bladeAir=mistColour(ray/max(.001,distance3D),distance3D)*(1.-visibility);
 ao*=visibility;
 float scatter=.47+.14*dot(across,sun.xz)+h*.16;
 blade=dye*ao*(ambient+localLight(p)+vec3(.264,.398,.579)*flash);
 bladeKey=dye*ao*tintSun*directSun*scatter*light*.93;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`
const fragment=`uniform highp sampler2DArray book;
uniform highp sampler2DShadow shadowDepth;
uniform float directSun;
varying vec3 bladeKey,bladeLight,bladeAir;
varying vec3 blade;
varying vec2 leaf;
varying float keepTint;
void main(){
 vec4 tuft=texture(book,vec3(leaf,16.));
 // Break each cut-out's long straight baseline into short root groups.
 float bunch=fract(floor(leaf.x*99.)*.1031);
 float end=.208*fract((bunch+33.33)*bunch*3.9);
 if(tuft.a<.33||leaf.y<end)discard;
 vec3 color=blade;
 if(directSun>.012)color+=bladeKey*texture(shadowDepth,bladeLight);
 color*=.72+.54*tuft.g;
 gl_FragColor=vec4(bladeAir+mix(color.g*vec3(.806,.91,.703),color,max(keepTint,smoothstep(.0,.25,leaf.y))),1.);
}`

export function patchBounds(x,z,quality,powder=0,loose=false){
  if(quality<1||powder>=buriedAt)return null
  const reach=quality===2?highReach:15
  if(Math.hypot(Math.max(0,Math.abs(x)-HALF),Math.max(0,Math.abs(z)-HALF))>reach)return null
  const step=loose?SIZE/(quality===2?222:164):quality===2?highStep:SIZE/340
  const bounds=c=>[Math.floor(clamp(c+HALF-reach,0,SIZE)/step),Math.ceil(clamp(c+HALF+reach,0,SIZE)/step)]
  const [l,r]=bounds(x),[b,t]=bounds(z)
  if(l>=r||b>=t)return null
  return {l,b,cols:r-l,rows:t-b,step,reach}
}

export class Meadow extends THREE.Mesh{
  constructor(view,tile){
    const geo=new THREE.InstancedBufferGeometry()
    const v=[],idx=[]
    for(let i=0;i<3;i++){
      const j=i*6
      v.push(-1,0,i,1,0,i,-1,.47,i,1,.47,i,-1,1,i,1,1,i)
      idx.push(j,j+1,j+2,j+1,j+3,j+2,j+2,j+3,j+4,j+4,j+3,j+5)
    }
    geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3))
    geo.setIndex(idx)
    const d=tile.d,map=new THREE.DataTexture(d.heights,GRID+1,GRID+1,THREE.RedFormat,THREE.FloatType)
    map.needsUpdate=true
    let layer,survey
    const {biome,temperature=.5,moisture=.5}=d.env||{}
    const arid=!!d.soil&&(biome==='desert'||biome==='dunes')
    if(d.soil){
      survey=new THREE.DataTexture(d.soil,9,9,THREE.RGBAFormat)
      survey.minFilter=survey.magFilter=THREE.LinearFilter
      survey.needsUpdate=true
    }
    if(d.cover){
      const extra=arid&&d.cover.length===3*coverSize
      // On a mixed dune both snow and bare rock also have zero turf.
      // Preserve their independent exclusion weights at each root.
      const pixels=extra?new Uint8Array(4*coverSize):d.cover.subarray(0,coverSize)
      if(extra)for(let i=0;i<coverSize;i++){
        pixels[i*4]=d.cover[i]
        pixels[i*4+1]=d.cover[i+coverSize]
        pixels[i*4+2]=d.cover[i+2*coverSize]
        pixels[i*4+3]=255
      }
      layer=new THREE.DataTexture(pixels,GRID+1,GRID+1,extra?THREE.RGBAFormat:THREE.RedFormat)
      layer.minFilter=layer.magFilter=THREE.LinearFilter
      layer.needsUpdate=true
    }
    const salt=new THREE.Vector2((d.origin[0]+d.seed)%1781,(d.origin[1]+d.seed)%2091)
    const runs=new GrassRuns(d,arid)
    const heat=clamp((temperature-.1)*1.51),stress=clamp((temperature+.08)*1.7)*clamp((.62-moisture)*3.15)
    const sward=new THREE.Vector4(survey?1:0,arid?1:0,heat,stress)
    geo.setAttribute('rowStart',runs.attribute)
    const u={...view.uniforms,splat:{value:tile.texture},heights:{value:map},habitat:{value:layer||tile.texture},patchGrid:{value:new THREE.Vector4()},
      sedimentMap:{value:survey||tile.texture},sward:{value:sward},
      stepWeight:{value:1},observer:{value:new THREE.Vector3()},salt:{value:salt},bladeFade:{value:new THREE.Vector3()}}
    super(geo,new THREE.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader:fragment,side:THREE.DoubleSide}))
    this.survey=survey;this.loose=arid&&!d.cover
    this.map=map;this.cover=layer;this.u=u;this.runs=runs;this.camera=view.cam
    this.renderOrder=2;this.frustumCulled=false
    tile.group.add(this)
  }
  // The view places the camera just before the scene matrix update. Fill
  // the instanced attribute here, before Three uploads it for this frame.
  updateMatrixWorld(force){
    super.updateMatrixWorld(force)
    if(!this.visible||!this.parent?.visible||!this.bounds)return
    const u=this.u
    this.runs.select(this,this.camera,this.bounds,u.observer.value,u.windVelocity.value,u.rain.value)
  }
  update(bounds,x,y,z,hide){
    this.u.stepWeight.value=hide?0:1
    // A homogeneous dune needs less than a fifth of a high-detail
    // meadow's root sites. Reuse the culler, draw and visibility limits.
    if(this.loose&&bounds)bounds=patchBounds(x,z,bounds.step===highStep?2:1,0,true)
    this.visible=!!bounds
    if(!bounds)return
    this.bounds=bounds
    const {l,b,cols,step,reach}=bounds
    this.u.patchGrid.value.set(l,b,l+cols,step)
    this.u.observer.value.set(x,y,z)
    // Fade length, earliest disappearance and spread in metres.
    this.u.bladeFade.value.set(.51*reach,.70*reach,.30*reach)
  }
  dispose(){
    this.survey?.dispose()
    this.cover?.dispose()
    this.map.dispose();this.geometry.dispose();this.material.dispose();this.removeFromParent()
  }
}
