import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {build} from 'esbuild'
import {library} from '../../src/crowd.js'
import {bindPose} from '../../src/wardrobe/mesh-packet.js'
import {distributionNotices} from '../distribution.mjs'
import {noticeMarkup} from '../../Elsewhere/tools/notices.mjs'

const root=resolve(import.meta.dirname,'../..')
// The same compact bind frame the game sends to its tailoring worker.
// The reference book never needs the actual character or animation clips.
export async function cuttingFrame(){
  const io=new NodeIO()
  const doc=await io.read(join(root,'assets/characters',library[0]+'.glb'))
  for(const texture of doc.getRoot().listTextures())texture.dispose()
  const bytes=await io.writeBinary(doc)
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  return bindPose(scene.getObjectByProperty('isSkinnedMesh',true).skeleton)
}

export async function inspection(){
  const [bind,result]=await Promise.all([cuttingFrame(),build({
    entryPoints:[join(import.meta.dirname,'models.js')],bundle:true,minify:true,write:false,
    format:'iife',globalName:'viewer',target:'es2022',legalComments:'none',logLevel:'silent'
  })])
  const texture=name=>'data:image/webp;base64,'+readFileSync(join(root,'assets',name+'.webp'),'base64')
  const files=JSON.stringify({bind,fabric:texture('fabric'),dermis:texture('dermis')}).replaceAll('<','\\u003c')
  const credits=distributionNotices('game').filter(([name])=>/^(three |earcut |@fontsource\/bebas-neue |Characters and motion)/.test(name))
  const script=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
  // Defer module initialisation, texture decoding and WebGL until first use.
  return '<script type="application/json" id="model-files">'+files+'</script>'+
    '<script>(()=>{const modal=document.getElementById("model");let show;'+
    'function create(){'+script+'\nreturn viewer.connect(modal)}'+
    'modal.addEventListener("inspect",e=>{show??=create();show(e.detail)})})()</script>'+
    '<template id="model-notices">'+noticeMarkup(credits)+'</template>'
}
