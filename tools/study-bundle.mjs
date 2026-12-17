import {build} from 'esbuild'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'

export async function studyPage(name,script,templatePath,define={},prepare=text=>text){
  const root=resolve(import.meta.dirname,'..')
  const result=await build({
    absWorkingDir:root,entryPoints:[script],bundle:true,format:'iife',target:'es2022',
    write:false,minify:true,legalComments:'inline',define,
    plugins:[{name:'study-browser',setup(b){
      b.onLoad({filter:/delaunator\.min\.js$/},({path})=>({
        contents:readFileSync(path,'utf8').replace('"object"==typeof exports','false')
          .replace('"undefined"!=typeof module','false').replace('module.exports=i()','globalThis.Delaunator=i()')
      }))
      b.onLoad({filter:/(architecture-study|fabric-lab)\.mjs$/},({path})=>{
        const cli=readFileSync(path,'utf8')
        const study=path.endsWith('architecture-study.mjs')
        const start=cli.indexOf(study?'export function construct(':'export function studyParcel(')
        const end=cli.indexOf(study?'export const imageCount':'export function taxonomyIndex(')
        if(start<0||end<start)throw Error('Update architecture browser entry for '+path)
        const imports=cli.slice(0,start).split('\n').filter(l=>l.startsWith('import ')&&!l.includes('node:'))
        return {contents:imports.join('\n')+'\n'+cli.slice(start,end)}
      })
    }}]
  })
  const template=prepare(readFileSync(resolve(root,templatePath),'utf8'))
  const html=template.replace('/*bundle*/',()=>result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  mkdirSync(resolve(root,'dist'),{recursive:true})
  writeFileSync(resolve(root,'dist',name),html)
}
