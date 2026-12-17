import {studyPage} from './study-bundle.mjs'
import {readArchive} from '../Elsewhere/tools/fabric-lab.mjs'
import {inspectionTerms} from './inspection-terms.mjs'

const terms=inspectionTerms(readArchive('ontology').concepts)
await studyPage('Interiors.html','tools/interior-view.js','tools/interiors.html',{
  INSTALLED_TERMS:JSON.stringify(terms)
})
console.log('Built dist/Interiors.html with '+Object.keys(terms).length+' fitted views')
