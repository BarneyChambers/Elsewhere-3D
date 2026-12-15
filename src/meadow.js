import * as THREE from 'three'
import {frostField,buriedAt} from './frost.js'
import {coverSize} from './ground-cover.js'
import {GRID,HALF,SIZE,clamp} from './geo.js'

// Each sector owns a compact grass patch. gl_InstanceID identifies a square on
// the world grid, so walking past a tile edge only changes submitted bounds.
// Height, cover and shadow coordinates are exactly those of the underlying tile.
const vertex=`
uniform sampler2D splat,heights,cloud,shadowDepth,weatherField,habitat;
uniform vec4 patchGrid;
uniform vec3 observer;
uniform vec2 salt;
uniform vec2 windVelocity,deck;
uniform vec4 cloudUV;
uniform float flash,skyCover,directSun;
uniform float time,rain,day,reach,stepWeight,powder;
uniform vec2 shift;
${frostField}
uniform mat4 lightMatrix;
uniform vec3 sun,tintSun;
varying vec3 blade;
varying vec2 leaf;
varying float ice;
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
void main(){
 blade=vec3(0.);leaf=vec2(0.);ice=0.;
 int cols=int(patchGrid.z);
 vec2 cell=patchGrid.xy+vec2(gl_InstanceID%cols,gl_InstanceID/cols);
 vec3 r=hash(cell+salt);
 vec2 root=(cell+r.xy)*patchGrid.w-64.;
 vec2 delta=root-observer.xz;
 float range=length(delta);
 gl_Position=vec4(2.,2.,2.,1.);
 if(range>reach)return;
 ivec2 size=textureSize(splat,0);
 vec3 cover=texelFetch(splat,clamp(ivec2((root/128.+.5)*vec2(size)),ivec2(0),size-1),0).rgb;
 int kind=int(floor(cover.r*255./12.));
 if(cover.g<.43 || !(kind==1||kind==2||kind==10||kind==12||kind==17||kind==18||kind==19))return;
 float zone=kind==19?textureLod(habitat,(root*.5+32.5)/65.,0.).r*255./64.:2.;
 float growth=smoothstep(1.,2.,zone);
 if(growth<=.0)return;
 vec2 xz=root+salt;
 float patchy=textureLod(cloud,xz*.00096,0.).r*.69+textureLod(cloud,xz*.005,0.).g*.31;
 if(r.z>(patchy+.31)*growth)return;
 if(powder>.023){
   vec2 mapXZ=root+modelMatrix[3].xz+shift;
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
 float scale=mix(1.,.0,smoothstep(reach*.58,reach,range));
 float height=(.089+.32*patchy+.105*r.x)*(.77+.35*sin(id*7.1+r.z*4.));
 if(kind==10||kind==18)height*=1.66;
 if(kind==19)height*=(.32+.68*growth)*(1.+.66*smoothstep(3.,3.95,zone));
 if(kind==12)height*=.35;
 float pressure=(1.-smoothstep(.12,.66,range))*stepWeight;
 height*=scale*(1.-.78*pressure)*(1.-.803*ice);
 vec2 site=root+across*.071;
 float y=ground(site)-.019-.025*r.z-.011*position.x*sin(7.*id+cell.x);
 vec2 offset=across*(.149+r.z*.121)*position.x*(1.-ice*.38);
 offset+=h*h*height*(perp*(.19+.32*r.y)+sway*(.091+.102*rain));
 offset+=h*h*height*windVelocity*(.023+.009*sway.x);
 offset+=.087*h*pressure*delta/max(.05,range);
 vec3 p=(modelMatrix*vec4(site.x+offset.x,y+h*height,site.y+offset.y,1.)).xyz;
 float light=1.;
 vec4 s=lightMatrix*vec4(p+vec3(0.,.075,0.),1.);
 vec3 uv=s.xyz*.5+.5;
 if(directSun>.012){
   light=smoothstep(-.00045,.00045,textureLod(shadowDepth,uv.xy,0.).r-uv.z+.00031);
   vec2 q=p.xz+sun.xz*((deck.x-p.y)/max(.071,sun.y+.071));
   float density=textureLod(weatherField,q/8192.+cloudUV.xy,1.25).r;
   light*=1.-.67*smoothstep(-.137,.113,density*.682+.196-mix(.708,.242,skyCover));
 }
 vec3 green=mix(vec3(.241,.286,.152),vec3(.505,.535,.284),patchy);
 vec3 straw=mix(vec3(.39,.345,.218),vec3(.51,.459,.285),r.y);
 float wilt=smoothstep(.52,1.04,r.x*.41+r.y*.24+patchy*.43);
 if(kind==2||kind==10)wilt=.76+.21*r.z;
 if(kind==19)wilt=mix(.96,mix(wilt,.76+.21*r.z,1.-smoothstep(.0,1.,abs(zone-3.))),growth);
 vec3 dye=mix(green,straw,wilt);
 if(kind==17&&r.x>.74&&h>.81)dye=vec3(.71,.48,.16);
 dye=mix(dye,vec3(.73,.807,.881),ice*.96);
 float ao=mix(.73,1.135,h)*cover.g*1.29;
 vec3 ambient=mix(vec3(.137,.186,.25),vec3(.76,.776,.707),day);
 float scatter=.47+.14*dot(across,sun.xz)+h*.16;
 blade=dye*ao*(ambient+tintSun*directSun*scatter*light*.93+vec3(.264,.398,.579)*flash);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`
const fragment=`uniform highp sampler2DArray book;
varying vec3 blade;
varying vec2 leaf;
varying float ice;
void main(){
 vec4 tuft=texture(book,vec3(leaf,16.));
 float end=fract(sin(floor(leaf.x*196.)*43.73)*881.327)*.27;
 if(tuft.a<.32 || leaf.y<end)discard;
 vec3 color=blade*(.64+.71*tuft.g);
 gl_FragColor=vec4(mix(color.g*vec3(.806,.91,.703),color,max(ice,smoothstep(.04,.42,leaf.y))),1.);
}`

export function patchBounds(x,z,quality,powder=0){
  if(quality<1||powder>=buriedAt)return null
  const reach=quality===2?23:15
  if(Math.hypot(Math.max(0,Math.abs(x)-HALF),Math.max(0,Math.abs(z)-HALF))>reach)return null
  const step=quality===2?SIZE/546:SIZE/340
  const bounds=c=>[Math.floor(clamp(c+HALF-reach,0,SIZE)/step),Math.ceil(clamp(c+HALF+reach,0,SIZE)/step)]
  const [l,r]=bounds(x),[b,t]=bounds(z)
  if(l>=r||b>=t)return null
  return {l,b,cols:r-l,rows:t-b,step,reach}
}

export class Meadow{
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
    const d=tile.d,map=this.map=new THREE.DataTexture(d.heights,GRID+1,GRID+1,THREE.RedFormat,THREE.FloatType)
    map.needsUpdate=true
    if(d.cover){
      const layer=this.cover=new THREE.DataTexture(d.cover.subarray(0,coverSize),GRID+1,GRID+1,THREE.RedFormat)
      layer.minFilter=layer.magFilter=THREE.LinearFilter
      layer.needsUpdate=true
    }
    const salt=new THREE.Vector2((d.origin[0]+d.seed)%1781,(d.origin[1]+d.seed)%2091)
    this.u={...view.uniforms,splat:{value:tile.texture},heights:{value:map},habitat:{value:this.cover||tile.texture},patchGrid:{value:new THREE.Vector4()},
      stepWeight:{value:1},observer:{value:new THREE.Vector3()},salt:{value:salt},reach:{value:1}}
    const material=new THREE.ShaderMaterial({uniforms:this.u,vertexShader:vertex,fragmentShader:fragment,side:THREE.DoubleSide})
    this.mesh=new THREE.Mesh(geo,material)
    this.mesh.renderOrder=2;this.mesh.frustumCulled=false
    tile.group.add(this.mesh)
  }
  update(bounds,x,y,z,hide){
    this.u.stepWeight.value=hide?0:1
    this.mesh.visible=!!bounds
    if(!bounds)return
    const {l,b,cols,rows,step,reach}=bounds
    this.mesh.geometry.instanceCount=cols*rows
    this.u.patchGrid.value.set(l,b,cols,step)
    this.u.observer.value.set(x,y,z)
    this.u.reach.value=reach
  }
  dispose(){
    this.cover?.dispose()
    this.map.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.removeFromParent()
  }
}

