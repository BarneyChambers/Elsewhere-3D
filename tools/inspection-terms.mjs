import {installationCatalog} from '../Elsewhere/src/installation.js'
import {stairCatalog} from '../Elsewhere/src/stair-concepts.js'
import {examples} from './installed-study.mjs'
import {stairExamples} from './stair-study.mjs'

// Keep the Architecture and Interiors menus in lockstep. Two features
// occur on both a balcony and a flight. Preserve earlier balcony links.
export function inspectionTerms(terms){
  const nodes=new Map(terms.map(node=>[node.id,node]))
  const choices={}
  for(const [catalog,refs,stair] of [[installationCatalog,examples(),false],[stairCatalog,stairExamples(),true]]){
    for(const [key,num] of Object.entries(catalog)){
      const id=String(num),term=nodes.get(id),ref=refs[key]
      if(!term||!ref||stair&&ref.id!==id)throw Error('Missing inspection for '+key)
      const shared=Object.hasOwn(choices,id)
      const name=term.label+(shared?' (stairs)':'')
      // A few Getty records repeat an English scope note verbatim.
      const note=term.definition?.replace(/^(.+) \1$/s,'$1')
      choices[shared?'stair-'+id:id]={id,key,name,note,ref,stair}
    }
  }
  return choices
}
