// Self-contained companion to the generated JSON. Reviewers can check every
// occurrence without running a development server or opening the game.
export function textReview(catalogue,expanded){
  const rows=catalogue.entries.map(entry=>({...entry,expanded:expanded.messages[entry.id]}))
  return '<!doctype html><html lang="en"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>Text review · Elsewhere 3D</title><style>'+
    '*{box-sizing:border-box}body{margin:0;background:#faf7ef;color:#142c36;font:1rem/1.45 system-ui}'+
    'header{background:#112d39;color:white;border-bottom:4px solid #f3a949}main,header>div{max-width:76rem;padding:1rem 4vw;margin:auto}'+
    'h1{margin:0}p{max-width:74ch}a{color:inherit}h2{font-size:1rem;color:#6e351c;overflow-wrap:anywhere}'+
    '.fields,.pages{display:flex;gap:1rem;flex-wrap:wrap;align-items:end}.fields label{display:grid;font-weight:600;gap:.25rem;max-width:100%}'+
    '.fields label:first-child{flex:1 1 16rem}input,select,button{min-width:0;max-width:100%;font:inherit;padding:.55rem .7rem;border:1px solid #467380;color:inherit;background:white}'+
    'button{background:#184254;color:white;cursor:pointer}button:disabled{background:#53636a;cursor:auto}'+
    ':focus-visible,article:target{outline:3px solid #b34814;outline-offset:3px}article{padding:.75rem 0 1.5rem;border-top:1px solid #abc0c4}'+
    'article div{display:grid;gap:.8rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))}'+
    'article p{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}article p+ p{background:#e0eced}article p{padding:.75rem .9rem;background:white}'+
    'summary{cursor:pointer;margin-top:.75rem}code{display:block;white-space:pre-wrap;overflow-wrap:anywhere}'+
    '.pages{margin:1rem 0;align-items:center}#status{margin:0 auto 0 0}details{line-height:1.6}'+
    '</style><header><div><h1>Elsewhere 3D · Text review</h1>'+
    '<p>Compare English with a wider reading test that reverses the order of named fields. The test language is artificial. Each entry links to its own location in this file.</p>'+
    '</div></header><main><div class="fields">'+
    '<label>Find text, a key or a source file<input id="query" type="search" autocomplete="off"></label>'+
    '<label>Use<select id="use"><option value="">All entries</option><option value="live">In the game preview</option>'+
    '<option value="reference">Catalogue only</option><option value="art">Required lettering</option><option value="fields">Two or more fields</option></select></label>'+
    '<button id="clear">Clear filters</button></div><div class="pages">'+
    '<p id="status" role="status"></p><button id="previous">Previous</button><button id="next">Next</button></div>'+
    '<div id="entries"></div><noscript>Enable JavaScript or open Catalogue.json, en.json and en-XA.json beside this file.</noscript></main>'+
    '<script id="text" type="application/json">'+JSON.stringify(rows).replaceAll('<','\\u003c')+'</script>'+
    '<script>('+installReview.toString()+')()</script></html>'
}

function installReview(){
  const $=id=>document.getElementById(id)
  const rows=JSON.parse($('text').textContent),size=40
  const fields=rows.map(row=>[row.id,row.source,row.expanded,row.role,...row.locations.flatMap(l=>[l.file,l.scope])].join(' ').toLowerCase())
  let shown=rows,start=0
  const add=(node,type,text='')=>{
    const tag=document.createElement(type)
    tag.textContent=text
    node.append(tag)
    return tag
  }
  function page(){
    const end=Math.min(shown.length,start+size),list=$('entries')
    list.replaceChildren()
    $('previous').disabled=start===0
    $('next').disabled=end>=shown.length
    $('status').textContent=shown.length?(start+1)+'–'+end+' of '+shown.length:'No matches'
    for(const row of shown.slice(start,end)){
      const item=add(list,'article')
      item.id=row.id
      const title=add(item,'h2')
      const link=add(title,'a',row.id)
      link.href='#'+row.id
      const compare=add(item,'div')
      for(const text of [row.source,row.expanded])add(compare,'p',text).dir='auto'
      const details=add(item,'details')
      add(details,'summary',row.role+' · '+(row.live?'In preview':'Catalogue only')+' · '+row.locations[0].file+' · '+row.locations.length+' occurrence'+(row.locations.length===1?'':'s'))
      for(const loc of row.locations){
        add(details,'code',loc.file+'  L'+loc.line+'  '+loc.scope)
        for(const [key,value] of Object.entries(loc.fields))add(details,'code','  {'+key+'}  ←  '+value)
      }
    }
  }
  function search(){
    start=0
    const use=$('use').value,q=$('query').value.trim().toLowerCase().split(/\s+/)
    shown=rows.filter((row,index)=>{
      if(use==='live'&&!row.live||use==='reference'&&row.live||use==='art'&&row.role!=='art'||use==='fields'&&row.values.length<2)return false
      return q.every(part=>fields[index].includes(part))
    })
    page()
  }
  function open(){
    const id=location.hash.slice(1),index=rows.findIndex(r=>r.id===id)
    if(index<0)return
    $('query').value=$('use').value=''
    shown=rows
    start=index-index%size
    page()
    $(id).scrollIntoView()
  }
  $('query').oninput=$('use').onchange=search
  $('clear').onclick=()=>{
    $('query').value=$('use').value=''
    search()
    $('query').focus()
  }
  $('next').onclick=()=>{start+=size;page()}
  $('previous').onclick=()=>{start-=size;page()}
  window.onhashchange=open
  page()
  open()
}
