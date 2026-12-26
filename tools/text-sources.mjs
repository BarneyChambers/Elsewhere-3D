// Read authored text before bundling. Never discover translations by walking
// the live DOM. A seed, a typed note and a generated town may look like an
// English sentence but must remain untouched in every edition.
import {parse} from 'acorn'
import {createHash} from 'node:crypto'
import {compatible,placeholders} from '../src/message-format.js'
import {esc} from '../src/icons.js'

const name=node=>node?.name||node?.value||node?.property?.name||''
const literal=n=>n?.type==='Literal'&&typeof n.value==='string'
const token=i=>'\ue501'+i+'\ue502'
const variable=/\ue501(\d+)\ue502/g
const htmlTag=/<!--[\s\S]*?-->|<\/?[a-z][a-z0-9-]*(?=\s|\/?>)(?:[^"'<>]|"[^"]*"|'[^']*')*>/ig
const attribute=/\b(aria-label|aria-description|aria-valuetext|placeholder|title|alt)\s*=\s*(["'])(.*?)\2/ig
const entity={amp:'&',quot:'"',apos:"'",'#39':"'",nbsp:'\u00a0'}
const decode=text=>text.replace(/&(amp|quot|apos|#39|nbsp);/g,(_,key)=>entity[key])
const fingerprint=s=>createHash('sha256').update(s).digest('hex').slice(0,16)
const moduleName=file=>file.replace(/^src\//,'').replace(/\.(?:js|mjs|html|css)$/,'').replaceAll('/','.')

function edits(source,changes,offset=0){
  let result='',pos=0
  for(const {start,end,value} of changes){
    if(start-offset<pos)throw Error('Overlapping translation ranges')
    result+=source.slice(pos,start-offset)+value
    pos=end-offset
  }
  return result+source.slice(pos)
}

// Use the last meaningful name, retaining an expression excerpt for reviewers.
// A pair such as a.name and b.name gets separate fields {name} and {name2}.
function fieldName(node){
  if(node.type==='ChainExpression')return fieldName(node.expression)
  if(node.type==='CallExpression'){
    const key=name(node.callee)
    if(['keyName','keyText','cap','compactKey'].includes(key)&&literal(node.arguments[0]))return node.arguments[0].value+'Key'
    if(['String','esc','pad2','round','ceil','floor'].includes(key)&&node.arguments[0])return fieldName(node.arguments[0])
    if(['toFixed','toUpperCase','toLowerCase'].includes(key))return fieldName(node.callee.object)
    return key
  }
  return node.type==='Identifier'||node.type==='MemberExpression'?name(node):''
}

function scopeName(ancestors){
  for(let i=ancestors.length-1;i>=0;i--){
    const n=ancestors[i]
    if(n.type==='SwitchCase'&&literal(n.test))return n.test.value
    if(n.type==='FunctionDeclaration'||n.type==='VariableDeclarator')return n.id?.name||'module'
    if(n.type==='MethodDefinition')return name(n.key)||'method'
  }
  return 'module'
}

function context(ancestors,current){
  for(let i=ancestors.length-1;i>=0;i--){
    const parent=ancestors[i]
    if(parent.type==='ConditionalExpression'&&parent.test!==current||parent.type==='LogicalExpression'){
      current=parent
      continue
    }
    if(parent.type==='Property')return {property:name(parent.key),technical:parent.key===current}
    if(parent.type==='ArrayExpression')return {position:parent.elements.indexOf(current),first:parent.elements[0]?.value}
    if(parent.type==='ReturnStatement')return {returns:true}
    if(parent.type==='CallExpression'||parent.type==='NewExpression'){
      return {call:name(parent.callee),index:parent.arguments.indexOf(current),attr:parent.arguments[0]?.value}
    }
    if(parent.type==='AssignmentExpression')return {property:name(parent.left)}
    if(parent.type==='VariableDeclarator')return {property:name(parent.id)}
    if(parent.type==='MemberExpression'||parent.type==='BinaryExpression'&&parent.operator!=='+'||parent.type==='SwitchCase')return {technical:true}
    return {}
  }
  return {}
}

// Some authored names are also gameplay identifiers. Include them in the
// review catalogue without substituting them in save data, keys or rules.
function roleFor(ctx,file,scope,source){
  const {call,index,property,position,attr}=ctx
  if(file==='src/player-help.js'&&(position!=null||['title','intro','note','name','text','helpHeading'].includes(property)))return 'help'
  if(file==='src/play-glossary.js'&&(scope==='modes'&&position<2||
    scope==='settingTerms'&&(position>0||call==='add'&&index===0)))return 'reference'
  if(file==='src/control-actions.js'&&(scope==='contextNames'||call==='group'&&index===0||position===1&&scope==='module'&&ctx.first!=='Left'))return 'action'
  if(file==='src/control-guide.js'&&['actionDetails','aim','hold','mouse'].includes(scope))return 'action'
  if(file==='src/captions.js'&&(['activity','spoken','relative','level'].includes(scope)||
    ['gun','nearbyGun','footstep','alert'].includes(scope)&&position===0))return 'caption'
  if(file==='src/postcards.js'&&(scope==='collections'||scope==='postcards'&&
    (['hint','title','body'].includes(property)||ctx.returns)))return 'postcard'
  if(file==='src/mission-rules.js'&&(scope==='lines'||['name','request','label','blocked'].includes(property)))return 'dialogue'
  if(file==='src/first-light-story.js'&&['carts','lightVoices'].includes(scope))return 'dialogue'
  if(file==='src/crew/ticket-story.js'&&(scope==='ticketVoices'||scope==='requests'&&property!=='driver'||scope==='ticketEndings'&&property==='title'))return 'dialogue'
  if(file==='src/crew/meet-story.js'&&scope==='meetVoices')return 'dialogue'
  if(file==='src/round-stories.js'&&(position!=null||
    ['meet','guiding','waiting','down','hurt','recovered','travel','settled','search','choice'].includes(property)||
    ['radio','relief'].includes(property)&&source.includes(' ')))return 'dialogue'
  if(file==='src/company.js'&&['trade','line'].includes(property))return 'dialogue'
  if(file==='src/armory.js'&&scope==='profiles'&&position===12||
    file==='src/provisions.js'&&[1,5].includes(position)&&scope==='ingredients'||
    file==='src/items.js'&&(call==='item'&&index===1||call==='provision'&&[1,5].includes(index)||
      call==='med'&&[1,3].includes(index)||property==='note'||scope==='module'&&[1,3].includes(position))||
    ['src/melee-kit.js','src/ordnance.js'].includes(file)&&['entries','rows'].includes(scope)&&[0,7].includes(position)||
    ['src/goods.js','src/products.js'].includes(file)&&[1,5,6].includes(position)||
    file==='src/recordings.js'&&scope==='catalogue'&&[2,5].includes(position))return 'description'
  if(file==='src/wardrobe/catalogue.js'&&(property==='name'||call==='look'&&index===1)||
    file==='src/coach/catalogue.js'&&scope==='sections'&&position===1||
    file==='src/coach/design.js'&&['forms','lampNames','rimNames','wingNames','stanceNames'].includes(scope)||
    file==='src/cycles/catalogue.js'&&(scope==='groups'&&position===1||scope==='profileNames'))return 'model'
  if(file==='src/display-options.js'&&scope==='qualityNames')return 'choice'
  if(file==='src/map-controls.js'&&['relativePlace','position'].includes(scope)&&ctx.returns)return 'map'
  if(file==='src/panels.js'&&(call==='fact'||scope==='coastal'))return 'fact'
  if(file==='src/finds.js'&&scope==='archives')return 'journal'
  if(file==='src/postcards.js'&&(call==='volume'&&index===1||call==='mode'&&index===2))return 'button'
  if(call==='hint'&&index===0&&file==='src/hud.js')return 'prompt'
  if(call==='gauge'&&index===1&&file==='src/hud.js')return 'prompt'
  if(file==='src/textures.js'&&scope==='notice'&&call==='fillText'&&index===0)return 'art'
  if(file==='src/underworld-signs.js'&&['storySigns','roomNames'].includes(scope)||
    file==='src/underworld-branch.js'&&scope==='works')return 'art'
  if(call==='button'&&index===1||call==='square'&&index===2||call==='arrow'&&index===2)return 'button'
  if(call==='setAttribute'&&index===1&&/^(?:aria-label|aria-description|aria-valuetext|title|placeholder|alt)$/.test(attr))return 'attribute'
  if(call==='fillText'&&index===0||call==='strokeText'&&index===0)return 'canvas'
  if(call==='loading'&&index===2)return 'status'
  if(['say','toast','announce','warnPlayer','message','routeFeedback','saveStatus','cancelSaves'].includes(call)&&index===0)return 'message'
  if(['ariaLabel','ariaDescription','textContent','innerText','placeholder','alt'].includes(property))return 'display'
  if(['title','tag'].includes(property)&&file==='src/panels.js')return 'heading'
  if(file==='src/panels.js'&&scope==='settingsContent'&&call==='select'&&index>0)return 'choice'
  if(file==='src/map-controls.js'&&['mapHint','compass'].includes(scope))return 'map'
  if(['note','description','hint','label','caption','title','message','reason','text','subtitle','detail'].includes(property))return 'copy'
  if(['name','line','trade'].includes(property))return 'content'
  return 'review'
}

function plausible(text,role){
  const words=text.replace(variable,'')
  if(!/\p{L}/u.test(words)||/[{}<>]/.test(words)||words.length>4096)return false
  if(!words.trim()||words.trim()==='Elsewhere 3D'||/^(?:m|km|m\/s|km\/h|kg|s|ms|°C|Hz|FM)$/.test(words.trim()))return false
  if(role==='copy'||role==='model'||role==='description'||role==='journal')return /[A-Z][a-z]|[a-z] [a-z]/.test(words)
  if(role!=='review'&&role!=='content')return true
  if(/^[a-z][a-zA-Z0-9._:/-]*$|^(?:Bearer |[.#][a-zA-Z]|\[data-|\[aria-|\(prefers-)/.test(words))return false
  if(/^[a-z0-9.:_/-]+$/.test(words)||/^(?:https?:|data:|\.?\.?\/|#[\w-]+$)/.test(words))return false
  if(/^(?:Key[A-Z]|Digit\d|Numpad\w+|Arrow\w+|ShiftLeft|ShiftRight|ControlLeft|ControlRight)$/.test(words))return false
  if(/^(?:M[-.\d]|(?:vec|mat)[234]\s|#[a-f0-9]{3,8}\b)|=[\\'"]|\/[\w.-]+\.(?:m?js|json|webp|woff2)$/i.test(words))return false
  return /[A-Z][a-z]|[A-Z]{2}|[\p{L}][\s.,?!…·-]/u.test(words)
}

// Split markup around actual tags, never pass a whole fragment, element ID,
// selector, URL, wire command, class name or style to a translator.
function segments(text,kind,visit){
  const tags=Array.from(text.matchAll(htmlTag))
  if(!tags.length)return visit(text,0,kind)
  let start=0,skip=false,implicit=false
  for(const m of tags){
    if(!skip)visit(text.slice(start,m.index),start,implicit?'content':'markup')
    const tag=m[0]
    start=m.index+tag.length
    skip=/^<(?:style|script|kbd|code)\b/i.test(tag)
    implicit=/^<option\b/i.test(tag)&&!/\bvalue=/.test(tag)
    if(tag.startsWith('<!--'))continue
    for(const attr of tag.matchAll(attribute)){
      visit(attr[3],m.index+attr.index+attr[0].indexOf(attr[2])+1,'attribute')
    }
  }
  if(!skip)visit(text.slice(start),start,'markup')
}

function template(node){
  const values=[]
  const part=(value,n)=>({text:value,start:n.loc.start.line,multiline:n.loc.end.line!==n.loc.start.line})
  const slot=n=>part(token(values.push(n)-1),n)
  function parts(n){
    if(literal(n))return [part(n.value,n)]
    if(n.type==='TemplateLiteral'){
      const list=[]
      for(const [i,quasi] of n.quasis.entries()){
        list.push(part(quasi.value.cooked,quasi))
        if(n.expressions[i])list.push(slot(n.expressions[i]))
      }
      return list
    }
    if(n.type==='BinaryExpression'&&n.operator==='+'){
      // Preserve grouped arithmetic. Only flatten the part we know is text.
      const left=parts(n.left)
      if(left){
        left.push(literal(n.right)?part(n.right.value,n.right):slot(n.right))
        return left
      }
      if(literal(n.right))return [slot(n.left),part(n.right.value,n.right)]
    }
    return null
  }
  const list=parts(node)
  if(!list)return null
  // A single returned expression may span dozens of authored lines.
  function lineAt(offset){
    for(const chunk of list){
      if(offset<chunk.text.length)return chunk.start+(chunk.multiline?chunk.text.slice(0,offset).split('\n').length-1:0)
      offset-=chunk.text.length
    }
    return node.loc.end.line
  }
  return {text:list.map(p=>p.text).join(''),values,lineAt}
}

function explicit(node,file,scope,source){
  const [id,pattern,values]=node.arguments
  const fail=reason=>{throw Error(file+':'+node.loc.start.line+' · '+reason)}
  if(!literal(id)||!/^[a-z][a-zA-Z0-9.-]+$/.test(id.value)||!literal(pattern)||!compatible(pattern.value,pattern.value))
    fail('Use a permanent message ID and plain source text')
  if(values&&values.type!=='ObjectExpression')fail(id.value+' needs named values')
  const fields={}
  for(const p of values?.properties||[]){
    const key=name(p.key)
    if(p.computed||!key||Object.hasOwn(fields,key))fail(id.value+' needs unambiguous field names')
    fields[key]=source.slice(p.value.start,p.value.end).slice(0,140)
  }
  const expected=Array.from(new Set(placeholders(pattern.value)))
  if(expected.sort().join('|')!==Object.keys(fields).sort().join('|'))fail(id.value+' has mismatched fields')
  return {id:id.value,source:pattern.value,file,line:node.loc.start.line,scope,role:'named',fields}
}

// Only the visible descriptions come from this imported data file. The
// region, stable outfit IDs, rare flag and item drops stay in the same order.
function occupationPlan(file,source){
  const rows=[],changes=[]
  const data=JSON.parse(source)
  let cursor=0
  function field(obj,key,ref){
    const id='occupation.'+ref+'.'+key,text=obj[key],raw=JSON.stringify(text)
    const at=source.indexOf(raw,cursor)
    if(!text||at<0)throw Error('Missing '+id)
    cursor=at+raw.length
    const line=source.slice(0,at).split('\n').length
    rows.push({id,source:text,file,line,scope:ref,role:'occupation',fields:{}})
    changes.push({start:at,end:cursor,id})
  }
  for(const group of data.groups){
    const ref=group.outfits[0].id.split('-')[0]
    for(const key of ['name','near'])field(group,key,ref)
    for(const outfit of group.outfits)for(const key of ['role','clothing'])field(outfit,key,outfit.id)
  }
  return {rows,render:messages=>edits(source,changes.map(c=>({...c,value:JSON.stringify(messages[c.id])})))}
}

// Keep offline reference prose alongside the interfaces that teach the same
// actions. Code spans and URLs describe stable technical values and links.
function guidePlan(file,source){
  const rows=[]
  let scope='opening',fenced=false
  source.split('\n').forEach((raw,index)=>{
    if(/^\s*(?:\x60{3}|~~~)/.test(raw)){fenced=!fenced;return}
    if(fenced||!raw.trim()||/^<!--/.test(raw))return
    const heading=/^#{1,5}\s+(.+)$/.exec(raw)
    if(heading)scope=heading[1]
    const fields={}
    const text=raw.replace(/^#{1,5}\s+/,'').replace(/!?\[([^\]]+)\]\([^)]+\)/g,'$1')
      .replace(/\x60([^\x60]+)\x60/g,(_,value)=>{
        const field='code'+(Object.keys(fields).length+1)
        fields[field]=value
        return '{'+field+'}'
      }).replaceAll('**','').replace(/<[^>]+>/g,'').trim()
    if(!/\p{L}/u.test(text)||!compatible(text,text))return
    const role=heading?'heading':raw.startsWith('|')?'table':'article'
    rows.push({id:moduleName(file)+'.'+role+'.'+fingerprint(scope+'\n'+text),file,scope,line:index+1,fields,source:text,role})
  })
  return {rows,render:()=>source}
}

// A plan owns immutable source ranges. It is applied only when building a
// language preview. Ordinary English builds do not depend on this parser.
export function sourcePlan(file,source){
  if(file.endsWith('/Zombie-outfits.json'))return occupationPlan(file,source)
  if(file.endsWith('.md'))return guidePlan(file,source)
  const rows=[],changes=[]
  // Recorded seeds and addresses, local sign scripts and regional proper
  // names belong to the represented place regardless of interface language.
  if(/^src\/(?:field-addresses|district-visits|stair-visits|venues\/visits|underworld-visits|regional-signs|souq|chinese-streets|service-wall|message-format)\.js$/.test(file))
    return {rows,render:()=>source,protected:true}
  const module=moduleName(file)
  function collect(text,values,scope,line,role,lineAt){
    const spans=[]
    segments(text,role,(raw,offset,kind)=>{
      const trimmed=raw.trim()
      const named=kind==='dialogue'&&!values.length&&compatible(trimmed,trimmed)
      if(!named&&!plausible(trimmed,kind))return
      const start=offset+raw.indexOf(trimmed),end=start+trimmed.length
      const fields={},tokens=new Map()
      if(named)for(const key of placeholders(trimmed)){
        tokens.set(key,'{'+key+'}')
        fields[key]=key
      }
      const english=decode(trimmed).replace(variable,(_,index)=>{
        const value=values[+index]
        const label=fieldName(value)
        const base=/^[a-zA-Z]\w*$/.test(label)?label:'value'
        let key=base,n=1
        while(tokens.has(key))key=base+(++n)
        tokens.set(key,token(index))
        fields[key]=source.slice(value.start,value.end).slice(0,140)
        return '{'+key+'}'
      })
      const id=module+'.'+scope+'.'+kind+'.'+fingerprint(english)
      const at=lineAt?lineAt(start):file.endsWith('.html')?line+text.slice(0,start).split('\n').length-1:line
      rows.push({id,source:english,file,line:at,scope,role:kind,fields})
      if(kind!=='review'&&kind!=='content')spans.push({id,start,end,tokens,kind})
    })
    return messages=>edits(text,spans.map(({id,start,end,tokens,kind})=>{
      let value=messages[id]
      if(!value)return {start,end,value:text.slice(start,end)}
      if(kind==='markup'||kind==='attribute')value=esc(value)
      return {start,end,value:value.replace(/\{(\w+)\}/g,(_,key)=>tokens.get(key))}
    }))
  }

  function walk(node,parents,out){
    if(!node||!node.type||/^(?:ImportDeclaration|ImportExpression|TaggedTemplateExpression)$/.test(node.type))return
    if(node.type==='CallExpression'&&node.callee.name==='phrase'&&file!=='src/expression.js'){
      rows.push(explicit(node,file,scopeName(parents),source))
      return
    }
    const t=template(node)
    const chain=[...parents,node]
    if(!t){
      for(const child of Object.values(node)){
        if(Array.isArray(child))for(const n of child)walk(n,chain,out)
        else if(child?.type)walk(child,chain,out)
      }
      return
    }
    const {text,values}=t,scope=scopeName(parents),ctx=context(parents,node)
    const before=rows.length
    const protectedField=['id','seed','key','selector','url','src','href','file','hash','command','code','cmd','kind','mode','type','className'].includes(ctx.property)
    const translate=ctx.technical||protectedField?null:collect(text,values,scope,node.loc.start.line,roleFor(ctx,file,scope,text),t.lineAt)
    const local=rows.length>before
    const nested=values.map(value=>{
      const inside=[]
      walk(value,chain,inside)
      return inside
    })
    if(!local&&!nested.some(list=>list.length))return
    out.push({start:node.start,end:node.end,render(messages){
      const result=local?translate(messages):text
      if(result===text)return apply(node,nested.flat(),messages)
      if(!values.length)return JSON.stringify(result)
      // Evaluate expressions once, in their original order. Only their
      // positions in the displayed sentence may change.
      const args=values.map((v,i)=>'String(('+apply(v,nested[i],messages)+'))')
      const display=JSON.stringify(result).replace(variable,(_,index)=>'"+v['+index+']+"')
      return '((v)=>'+display+')(['+args.join(',')+'])'
    }})
  }
  function apply(node,list,messages){
    return edits(source.slice(node.start,node.end),list.map(c=>({...c,value:c.render(messages)})),node.start)
  }
  if(file.endsWith('.html')){
    const translate=collect(source,[],'shell',1,'markup')
    return {rows,render:translate}
  }
  if(file.endsWith('.css')){
    for(const m of source.matchAll(/\bcontent:\s*(["'])(.*?)\1/g)){
      const start=m.index+m[0].indexOf(m[1])+1
      const translate=collect(m[2],[],'content',source.slice(0,start).split('\n').length,'style')
      changes.push({start,end:start+m[2].length,render:msg=>translate(msg).replace(/["'\\]/g,'\\$&')})
    }
  }else walk(parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true}),[],changes)
  return {rows,render:messages=>apply({start:0,end:source.length},changes,messages)}
}
