import {studyPage} from './study-bundle.mjs'
import {readArchive} from '../Elsewhere/tools/fabric-lab.mjs'
import {installationCatalog} from '../Elsewhere/src/installation.js'
import {examples} from './installed-study.mjs'

const refs=examples(),terms=readArchive('ontology').concepts
const installations=Object.entries(installationCatalog).map(([key,id])=>{
  const term=terms.find(c=>c.id===String(id))
  if(!term||!refs[key])throw Error('Missing installation example for '+key)
  return [term.id,{key,name:term.label,note:term.definition,ref:refs[key]}]
})
await studyPage('Interiors.html','tools/interior-view.js','tools/interiors.html',{
  INSTALLED_TERMS:JSON.stringify(Object.fromEntries(installations))
})
console.log('Built dist/Interiors.html')
