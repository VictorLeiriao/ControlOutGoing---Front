import {labels} from './nutrients'
const names=[/valor energetico|energia/,/proteinas?/,/carboidratos?/,/gorduras totais/,/fibras?/,/calcio/,/ferro/,/sodio/,/^agua/,/acucares totais/,/acucares adicionados/,/acucares livres/,/gorduras saturadas/,/gorduras trans/,/potassio/,/magnesio/,/vitamina c/]
export function labelValues(text:string,column:number){
 const v:(number|null)[]=labels.map(()=>null)
 for(const raw of text.split(/\r?\n/)){
  const line=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const index=names.findIndex(r=>r.test(line))
  if(index<0)continue
  const match=line.match(names[index])!
  const tail=line.slice(match.index!+match[0].length)
  const values=[...tail.matchAll(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|µg|g|kcal|kj|%)?/g)].filter(m=>m[2]!=='%')
  const value=values[column]
  if(!value||value[2]==='kj'||/[<>≤≥]/.test(tail))continue
  let n=Number(value[1].replace(',','.'))
  if([5,6,7,14,15,16].includes(index)){
   if(value[2]==='g')n*=1000
   if(value[2]==='mcg'||value[2]==='µg')n/=1000
  }else if(value[2]==='mg')n/=1000
  v[index]=n
 }
 return v
}
export function normalizeLabel(v:(number|null)[],portion:number){
 if(!Number.isFinite(portion)||portion<=0)throw Error('Informe a quantidade da coluna em gramas ou ml.')
 if(!v.some(x=>x!=null))throw Error('Informe pelo menos um nutriente.')
 if(v.some(x=>x!=null&&(!Number.isFinite(x)||x<0)))throw Error('Confira os valores nutricionais.')
 const out=v.map(x=>x==null?null:x*100/portion)
 if(out.some((x,i)=>x!=null&&labels[i].endsWith('(g)')&&x>100))throw Error('Confira a coluna e a quantidade da porção.')
 const [total,added,free]=out.slice(9,12)
 if(total!=null&&(added!=null&&added>total||free!=null&&free>total)||added!=null&&free!=null&&added>free)throw Error('Confira os açúcares totais, adicionados e livres.')
 return out
}
