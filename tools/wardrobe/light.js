import * as T from 'three'

// The inspection light shares the pose texture and tailor vertex code.
// Crowd mode keeps the game's single colour pass, even for small groups.
export class FittingLight{
  constructor(){
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,8.1)
    this.transform={value:new T.Matrix4()}
    this.depth={value:null}
  }
  frame(mode,width){
    if(mode!=='inspect'&&mode!=='compare'){
      this.target?.dispose()
      this.target=null
      this.depth.value=null
      return
    }
    const w=Math.max(2,width*1.07+.62)
    const h=2.98+w*.28
    const camera=this.camera
    Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2})
    camera.position.set(-.69,.78,.82).normalize().multiplyScalar(4.09)
    camera.position.y+=.99
    camera.lookAt(0,.99,0)
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    this.transform.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const x=w<3?1024:1536,y=1536
    if(!this.target){
      this.target=new T.WebGLRenderTarget(x,y,{format:T.RedFormat,depthTexture:new T.DepthTexture(x,y)})
    }else this.target.setSize(x,y)
    this.depth.value=this.target.depthTexture
  }
  render(gl,scene,floor){
    if(!this.target)return
    for(const mesh of scene.children){
      if(mesh===floor)continue
      const original=mesh.material
      mesh.lit=original
      mesh.material=mesh.shadow??=new T.ShaderMaterial({
        vertexShader:original.vertexShader,defines:original.defines,side:T.DoubleSide,
        uniforms:original.uniforms,colorWrite:false,fragmentShader:'void main(){gl_FragColor=vec4(1.);}'
      })
    }
    floor.visible=false
    gl.setRenderTarget(this.target)
    gl.render(scene,this.camera)
    gl.setRenderTarget(null)
    floor.visible=true
    for(const mesh of scene.children)if(mesh!==floor)mesh.material=mesh.lit
  }
}

export const softLight=`
#ifdef INSPECTION
uniform sampler2D shadowDepth;
uniform mat4 lightSpace;
float filterKey(vec3 p,float incidence){
  vec3 coord=(lightSpace*vec4(p,1.)).xyz*.5+.5;
  if(any(lessThan(coord,vec3(0.)))||any(greaterThan(coord,vec3(1.))))return 1.;
  vec2 pixel=1./vec2(textureSize(shadowDepth,0));
  float z=coord.z-.00027-.00045*(1.-incidence);
  float distance=max(0.,z-texture2D(shadowDepth,coord.xy).r);
  vec2 width=pixel*(1.53+min(5.,distance*202.));
  vec2 ray=vec2(.991,.131);
  float weight=0.,visible=0.;
  for(int i=0;i<18;i++){
    float r=(float(i)+.5)/18.;
    vec2 tap=ray*sqrt(r);
    float occluder=texture2D(shadowDepth,coord.xy+tap*width).r;
    float smoothness=.00031+r*.00038;
    visible+=(1.-.6*r)*smoothstep(-smoothness,smoothness,occluder-z);
    weight+=1.-.6*r;
    ray=mat2(-.737369,.67549,-.67549,-.737369)*ray;
  }
  return clamp(visible/weight,0.,1.);
}
#endif
vec3 illuminate(vec3 p,vec3 n,vec3 dye){
  vec3 key=normalize(vec3(-.69,.78,.82));
  vec3 halfLight=normalize(key+vec3(0.,0.,1.));
  float facing=clamp(dot(n,key),0.,1.);
  float visibility=1.;
  #ifdef INSPECTION
    visibility=filterKey(p,facing);
  #endif
  bool skin=surfaceFinish.x<-.5&&surfaceFinish.x> -2.5;
  bool face=surfaceFinish.x< -3.5;
  float wrap=skin||face?.23:.09;
  float soft=max(0.,(dot(n,key)+wrap)/(1.+wrap));
  float neck=skin?max(0.,-surfaceFinish.w):0.;
  float spec=surfaceFinish.x< -2.5?.093:mix(surfaceFinish.y,.093,neck);
  float response=pow(max(dot(halfLight,n),0.),mix(18.,59.,spec))*visibility;
  float rim=clamp(dot(normalize(vec3(.79,.41,-.59)),n),0.,1.);
  float edge=pow(clamp(1.-n.z,0.,1.),3.);
  float sky=.52+.48*n.y;
  vec3 scatter=mix(vec3(.28,.215,.205),vec3(.49,.573,.641),sky);
  vec3 fill=vec3(.055,.059,.065)*max(0.,dot(n,normalize(vec3(.49,.04,.83))));
  vec3 sun=vec3(.664,.607,.521)*soft*(.13+.87*visibility);
  vec3 shade=dye*(scatter+sun+fill);
  float kick=.75*rim*rim+.25*edge;
  shade+=vec3(.74,.87,1.)*kick*(.22+.145*spec+.23*dye);
  shade+=vec3(1.,.946,.853)*(.39*spec+.034)*response;
  if(skin||face)shade+=vec3(.029,.007,.004)*(1.-facing)*visibility;
  return shade;
}
`

// Soft heel contacts above a broad pool of occlusion, in one instanced
// draw. The canvas is transparent so this also works over a dark floor.
export function ground(count){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 local;
      void main(){
        local=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 local;
      float shadow(vec2 v){return exp(-dot(v,v));}
      void main(){
        vec2 p=local;
        float pool=.36*shadow((p-vec2(.1,.09))*vec2(2.12,2.28));
        float contact=.49*shadow((vec2(abs(p.x),p.y)-vec2(.264,.01))*vec2(6.1,5.25));
        gl_FragColor=vec4(.038,.053,.054,min(.86,pool+contact));
      }
    `
  })
  // Double-sided transparent materials may otherwise cost two passes.
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(2,2),material,count)
  mesh.frustumCulled=false
  return mesh
}
