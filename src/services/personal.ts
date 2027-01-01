import {prefix,upload,saveDocument} from './diarySync'
import { useEffect, useState } from 'react'
import { session } from './expenseQueue'
import {automaticSync} from './syncSettings'

export function useRows<T>(name:string) {
  const key = 'personal.v1.' + session()!.owner + '.' + name
  const [rows,set] = useState<T[]>(()=>JSON.parse(localStorage.getItem(key) || '[]'))
  useEffect(()=>{
    const reload=(event:Event)=>{
      if((event as CustomEvent).detail===name && key===prefix()+name)set(JSON.parse(localStorage.getItem(key)||'[]'))
    }
    const update=()=>{if(key===prefix()+name)set(old=>{
      const value=localStorage.getItem(key)||'[]'
      return JSON.stringify(old)===value?old:JSON.parse(value)
    })}
    window.addEventListener('personal-refresh',update)
    window.addEventListener('quick-entry',reload)
    return ()=>{window.removeEventListener('quick-entry',reload);window.removeEventListener('personal-refresh',update)}
  },[key,name])
  function save(next:T[]) {
    try {
      if (!session() || key !== 'personal.v1.' + session()!.owner + '.' + name) throw Error()
      saveDocument(key,JSON.stringify(next))
      if(localStorage.getItem(prefix()+'sync')&&(name==='syncSettings'||automaticSync()))void upload(key).catch(()=>{})
      set(next)
      return true
    } catch { alert('Não foi possível salvar. Verifique sua sessão e o espaço disponível.'); return false }
  }
  return [rows,save] as const
}

export type Task = {id:string,day:number,time:string,title:string,minutes:number}
export type Asset={id:string,month:string,bank:string,title:string,cents:number}
export const money=(n:number)=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
