import {prefix} from './diarySync'

export type SyncSettings={automatic:boolean}
export const automaticSync=()=>{
 try{return (JSON.parse(localStorage.getItem(prefix()+'syncSettings')||'[]') as SyncSettings[])[0]?.automatic!==false}
 catch{return true}
}
