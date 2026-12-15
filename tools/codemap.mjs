import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {transformSync} from 'esbuild'
import {graph} from './codemap/graph.mjs'

const base=fileURLToPath(new URL('../',import.meta.url))
const read=path=>readFileSync(join(base,'tools/codemap',path),'utf8').replaceAll('\r\n','\n')
const payload=value=>JSON.stringify(value).replaceAll('<','\\u003c')

export function codeMap({model,sources}){
  // The data blocks are inert. Source samples are displayed with textContent.
  const js=transformSync(read('map.js'),{format:'iife',target:'es2022',legalComments:'none'}).code
  return read('index.html')
    .replace('/*CSS*/',()=>read('map.css'))
    .replace('/*JS*/',()=>js.replace(/<\/script/gi,'<\\/script'))
    .replace('<!--INDEX-->',()=>payload(model))
    .replace('<!--SOURCES-->',()=>payload(sources))
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const result=graph()
  const {files,groups,trails,revisions}=result.model
  for(const [name,{ref,dirty}] of Object.entries(revisions))console.log(name,ref,dirty?'(working copy)':'')
  console.log(files.length+' paths, '+groups.length+' systems, '+trails.length+' guided routes, '+
    files.reduce((n,f)=>n+f.imports.length,0)+' local imports.')
  if(!process.argv.includes('--check')){
    mkdirSync(join(base,'dist'),{recursive:true})
    writeFileSync(join(base,'dist','Code map.html'),codeMap(result))
    console.log('Built dist/Code map.html')
  }
}
