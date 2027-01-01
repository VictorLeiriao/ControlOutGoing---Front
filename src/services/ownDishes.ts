import type {Food,Entry} from '../components/Diary'
import {norm,read} from './pocket'
import {labels,total} from './nutrients'

type Recipe={title:string,items:Entry[]}

export function ownDishes(query:string):Food[]{
 const tokens=norm(query).split(/[^a-z0-9]+/).filter(t=>t.length>1&&!['da','de','do','ao','com','na','no'].includes(t))
 if(!tokens.length)return []
 const results:Food[]=[]
 for(const recipe of read<Recipe>('recipes')){
  if(!recipe?.title||!recipe.items?.length)continue
  const matches=norm([recipe.title,...recipe.items.map(r=>r.name)].join(' '))
  if(!tokens.every(t=>matches.includes(t)))continue
  const weight=recipe.items.reduce((sum,item)=>sum+item.grams,0)
  if(!Number.isFinite(weight)||weight<=0)continue
  const v=labels.map((_,i)=>{
   const {value,missing}=total(recipe.items,i)
   return missing||value==null?null:value*100/weight
  })
  results.push({name:recipe.title+' · Minha receita',v,estimated:true,
   source:'Minha receita · soma dos pesos informados, sem ajuste de rendimento',
   ingredients:recipe.items.map(item=>({name:item.name,grams:Math.round(item.grams*1000/weight)/10}))})
 }
 return results.slice(0,5)
}
