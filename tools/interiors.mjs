import {studyPage} from './study-bundle.mjs'
import {readArchive} from '../Elsewhere/tools/fabric-lab.mjs'
import {installationCatalog} from '../Elsewhere/src/installation.js'
import {examples} from './installed-study.mjs'

const refs=examples(),terms=readArchive('ontology').concepts
const installations=Object.entries(installationCatalog).map(([key,id])=>{
  const term=terms.find(c=>c.id===String(id))
  if(!term||!refs[key])throw Error('Missing installation example for '+key)
  // Some Getty scope notes repeat the same English text. Display one
  // copy and retain the verbatim record in the archive.
  const note=term.definition?.replace(/^(.+) \1$/s,'$1')
  return [term.id,{key,name:term.label,note,ref:refs[key]}]
})
await studyPage('Interiors.html','tools/interior-view.js','tools/interiors.html',{
  INSTALLED_TERMS:JSON.stringify(Object.fromEntries(installations))
})
console.log('Built dist/Interiors.html')
