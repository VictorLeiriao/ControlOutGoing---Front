import {useEffect,useMemo,useState} from 'react'
import {Link} from 'react-router-dom'
import api from '../services/ApiService'
import {session} from '../services/expenseQueue'
import {norm,read} from '../services/pocket'

type Result={id:string,area:string,title:string,detail:string,url:string,date?:string}
type LocalRow={id:string,title?:string,text?:string,date?:string,notes?:string}
type Space={id:string,name:string}
type Document={name:string,body:string}
const localSources:[string,string,string][]=[['focus','Tarefas','/foco'],['appointments','Compromissos','/agenda'],['notes','Anotações','/notas'],['goals','Metas','/metas']]
function localResults():Result[]{
 return localSources.flatMap(([key,area,url])=>{
  try{return read<LocalRow>(key).filter(row=>row&&typeof row==='object').map(row=>({id:key+':'+row.id,area,title:row.title||row.text?.slice(0,90)||'Sem título',detail:row.notes||row.text||'',date:row.date,url}))}
  catch{return []}
 })
}
function searchableFamilyRows(body:string):LocalRow[]{
 try{const rows=JSON.parse(body);return Array.isArray(rows)?rows.filter(row=>row&&typeof row==='object'&&typeof row.id==='string'):[]}
 catch{return []}
}
export default function Search(){
 const [query,setQuery]=useState('')
 const [local,setLocal]=useState<Result[]>(localResults)
 const [remote,setRemote]=useState<Result[]>([])
 const [status,setStatus]=useState('Digite para buscar em seus dados.')
 const owner=session()?.owner
 const hasQuery=Boolean(query.trim())
 useEffect(()=>{const refresh=()=>setLocal(localResults());refresh();window.addEventListener('personal-refresh',refresh);return()=>window.removeEventListener('personal-refresh',refresh)},[owner])
 useEffect(()=>{
  let active=true
  if(!hasQuery){setRemote([]);setStatus('Digite para buscar em seus dados.');return()=>{active=false}}
  setRemote([])
  setStatus('Consultando dados sincronizados…')
  async function load(){
   const results:Result[]=[]
   let failures=0
   const finance=await Promise.allSettled([api.getExpenses(),api.getUserIncomes(),api.getInvestments()])
   if(finance[0].status==='fulfilled')results.push(...finance[0].value.value.map(x=>({id:'expense:'+x.id,area:'Gastos',title:x.description,detail:x.value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),date:x.date,url:'/expenses'})))
   else failures++
   if(finance[1].status==='fulfilled')results.push(...finance[1].value.value.map(x=>({id:'income:'+x.id,area:'Rendas',title:'Renda',detail:x.value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),date:x.date,url:'/income'})))
   else failures++
   if(finance[2].status==='fulfilled')results.push(...finance[2].value.value.map(x=>({id:'investment:'+x.id,area:'Investimentos',title:x.description,detail:x.value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),date:x.date,url:'/investments'})))
   else failures++
   try{
    const spaces=await api.authenticatedRequest<Space[]>('/family')
    for(const space of spaces){
     try{
      const data=await api.authenticatedRequest<{documents:Document[]}>(`/family/${space.id}`)
      for(const document of data.documents.filter(d=>['agenda','tasks','houseDocs'].includes(d.name))){
       const rows=searchableFamilyRows(document.body)
       for(const row of rows)results.push({id:space.id+':'+document.name+':'+row.id,area:'Família · '+space.name,title:row.title||'Sem título',detail:row.notes||'',date:row.date,url:'/familia'})
      }
     }catch{failures++}
    }
   }catch{failures++}
   if(active&&session()?.owner===owner){setRemote(results);setStatus(failures?'Algumas fontes estão indisponíveis. Resultados parciais.':'')}
  }
  void load()
  return ()=>{active=false}
 },[owner,hasQuery])
 const results=useMemo(()=>{
  const words=norm(query).split(' ').filter(Boolean)
  if(!words.length)return []
  return [...local,...remote].filter(row=>words.every(word=>norm([row.title,row.detail,row.area,row.date||''].join(' ')).includes(word))).sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,100)
 },[query,remote,local])
 return <main className="max-w-3xl mx-auto space-y-4 pb-24"><h1 className="text-2xl font-bold">Busca global</h1>
  <label className="block">Buscar por nome, texto ou data<input className="input w-full" type="search" autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ex.: aluguel, consulta, documento"/></label>
  <p className="text-sm text-slate-600" role="status">{status||(!query.trim()?'Digite para buscar em seus dados.':`${results.length} resultado(s)${results.length===100?' — mostrando os primeiros 100':''}.`)}</p>
  {results.map(row=><Link className="block rounded-2xl border bg-white p-4" key={row.id} to={row.url}><small className="text-teal-800">{row.area}{row.date?' · '+row.date.slice(0,10):''}</small><strong className="block break-words">{row.title}</strong>{row.detail&&<p className="text-sm text-slate-600 line-clamp-2 break-words">{row.detail}</p>}</Link>)}
  {query.trim()&&!results.length&&!status&&<p>Nenhum resultado encontrado.</p>}
  <p className="text-xs text-slate-600">Dados pessoais deste aparelho e dados sincronizados da sua conta. Os espaços familiares são consultados conforme seu acesso atual.</p>
 </main>
}
