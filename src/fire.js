import * as THREE from 'three'

// One draw per nearby, lit fire. All three layers share the same wind field,
// simulation clock and particle origins so photo mode can freeze any flame.
function particles(){
  const pos=[],uv=[],ids=[],indices=[]
  for(let i=0;i<45;i++){
    const k=i*4
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      pos.push(u-.5,v,0)
      uv.push(u,v)
      ids.push(i)
    }
    indices.push(k,k+1,k+2,k+2,k+3,k)
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geo.setAttribute('id',new THREE.Float32BufferAttribute(ids,1))
  geo.setIndex(indices)
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(.46,1.4,0),2.74)
  return geo
}

const vertex=`
attribute float id;
uniform float time;
varying vec2 st;
varying vec3 trail;
float rand(float x){return fract(sin(x*164.137)*17971.348);}
void main(){
  float a=rand(id+2.97),b=rand(id+9.01),c=rand(id+.051);
  vec3 emitter=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
  float phase=fract(time*.51+a);
  vec2 size;
  vec2 ring=vec2(cos(b*6.283),sin(b*6.283));
  float kind;
  if(id<9.){
    kind=0.;
    phase=fract(time*(.29+.18*b)+a);
    emitter.y+=.42+phase*2.02;
    emitter.xz+=ring*.14+phase*vec2(.39+.12*sin(time*2.+a),-.14);
    size=vec2(.41+.95*phase);
  }else if(id<18.){
    kind=1.;
    float r=sqrt(c)*.27;
    float sway=.036*sin(time*4.+id)+.047;
    emitter.xz+=ring*r+vec2(sway*uv.y,0.);
    emitter.y+=.12-.082*c;
    size=vec2(.37-.08*a,.68+.31*(1.-c)+.106*sin(time*(5.+a*4.)+id));
  }else{
    kind=2.;
    phase=fract(time*(.5+.41*b)+a);
    emitter.xz+=ring*.22+phase*vec2(.39+.104*sin(time*4.+id),.092*cos(time*2.+id));
    emitter.y+=.24+phase*(.74+1.07*c);
    size=vec2(.008+.012*a,.012+.029*b);
  }
  vec4 eye=viewMatrix*vec4(emitter,1.);
  eye.xy+=position.xy*size;
  gl_Position=projectionMatrix*eye;
  trail=vec3(kind,a,phase);
  st=uv;
}`
const fragment=`
uniform sampler2D cloud;
uniform float time,day;
varying vec2 st;
varying vec3 trail;
float n(vec2 p){return texture(cloud,p/256.).r;}
void main(){
  vec2 dir=st*vec2(2.,-3.3)+vec2(67.*trail.y,time*(2.49+trail.y));
  float lifetime=sin(trail.z*3.14159);
  vec2 q=st*2.-1.;
  if(trail.x<.5){
    float smoke=n(dir*.92)*.75+n(dir*3.)*.25;
    float alpha=max(0.,(1.-dot(q,q))*(smoke-.21))*.28*lifetime;
    gl_FragColor=vec4(vec3(.328,.31,.286)*(.28+day),alpha);
  }else if(trail.x<1.5){
    float value=n(dir*1.4)*.58+n(dir*3.4)*.27+n(dir*7.9)*.15;
    float r=abs(q.x+(value-.47)*st.y*1.14);
    float f=value*1.28-.79*st.y-r*.49-.116;
    float fade=smoothstep(0.,.29,st.y)*(1.-smoothstep(.68,1.,st.y))*(1.-smoothstep(.6,.99,r));
    vec3 col=mix(vec3(1.03,.226,.029),vec3(1.47,.806,.23),smoothstep(-.06,.34,f));
    col+=vec3(.0,.22,.41)*smoothstep(.41,.62,f);
    float alpha=(.11+smoothstep(.0,.27,f)*.82)*fade;
    gl_FragColor=vec4(col,alpha);
  }else gl_FragColor=vec4(1.55,.6,.134,lifetime*max(0.,1.-dot(q,q)));
}`
export function firePlume(view){
  const {cloud,time,day}=view.uniforms
  const material=new THREE.ShaderMaterial({uniforms:{cloud,time,day},vertexShader:vertex,fragmentShader:fragment,
    transparent:true,depthWrite:false,side:THREE.FrontSide})
  const mesh=new THREE.Mesh(particles(),material)
  mesh.layers.enable(2)
  return mesh
}
