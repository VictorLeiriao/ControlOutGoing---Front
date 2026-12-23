import {prefix,upload} from './diarySync'
import { useState } from 'react'
import { session } from './expenseQueue'

export function useRows<T>(name:string) {
  const key = 'personal.v1.' + session()!.owner + '.' + name
  const [rows,set] = useState<T[]>(()=>JSON.parse(localStorage.getItem(key) || '[]'))
  function save(next:T[]) {
    try {
      if (!session() || key !== 'personal.v1.' + session()!.owner + '.' + name) throw Error()
      localStorage.setItem(key,JSON.stringify(next))
      localStorage.setItem('dirty.'+key,'yes')
      if(localStorage.getItem(prefix()+'sync'))void upload(key).catch(()=>{})
      set(next)
      return true
    } catch { alert('Não foi possível salvar. Verifique sua sessão e o espaço disponível.'); return false }
  }
  return [rows,save] as const
}

export type Task = {id:string,day:number,time:string,title:string,minutes:number}
export type Asset={id:string,month:string,bank:string,title:string,cents:number}
export const money=(n:number)=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
