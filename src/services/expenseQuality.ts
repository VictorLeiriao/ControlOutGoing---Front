export type QualityExpense={id:number,description:string,value:number,date:string,idDebited:number,isRecurring?:boolean,installmentCount?:number,installmentNumber?:number}
export type QualityFinding={id:number,kind:'duplicate'|'amount',message:string}

const normalized=(text:string)=>text.trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR')
export function expenseQuality(entries:QualityExpense[]):QualityFinding[]{
 const findings:QualityFinding[]=[]
 const groups=new Map<string,QualityExpense[]>()
 for(const item of entries){
  if(!Number.isFinite(item.value)||item.value<=0){findings.push({id:item.id,kind:'amount',message:'Valor nulo, negativo ou inválido.'});continue}
  if(item.isRecurring||Number(item.installmentCount)>1||Number(item.installmentNumber)>1)continue
  const key=[item.date.slice(0,10),item.idDebited,Math.round(item.value*100),normalized(item.description)].join('|')
  groups.set(key,[...(groups.get(key)||[]),item])
 }
 for(const group of groups.values())if(group.length>1){
  for(const item of group)findings.push({id:item.id,kind:'duplicate',message:`Possível lançamento repetido (${group.length} registros com data, conta, valor e descrição iguais).`})
 }
 const positive=entries.map(item=>item.value).filter(value=>Number.isFinite(value)&&value>0).sort((a,b)=>a-b)
 if(positive.length>=8){
  const median=(positive[Math.floor((positive.length-1)/2)]+positive[Math.floor(positive.length/2)])/2
  for(const item of entries)if(item.value>=500&&item.value>=5*median){
   findings.push({id:item.id,kind:'amount',message:'Valor pelo menos 5 vezes maior que a mediana dos gastos deste mês.'})
  }
 }
 return findings.sort((a,b)=>a.kind.localeCompare(b.kind)||a.id-b.id)
}
