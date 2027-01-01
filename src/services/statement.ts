import type {Entry} from './planning'
export type BankRow={date:string,title:string,cents:number,ref:string}
function fields(line:string,sep:string){
 const result:string[]=[]
 let value='',quoted=false
 for(let i=0;i<line.length;i++){
  const c=line[i]
  if(c==='"'){
   if(quoted&&line[i+1]==='"'){value+='"';i++}
   else quoted=!quoted
  }else if(c===sep&&!quoted){result.push(value.trim());value=''}
  else value+=c
 }
 if(quoted)throw Error('Aspas incompletas no CSV.')
 return result.concat(value.trim())
}
function row(date:string,title:string,amount:string,id=''):BankRow{
 date=date.trim().replace(/^(\d\d)\/(\d\d)\/(\d{4})$/,'$3-$2-$1')
 let raw=amount.trim().replace(/R\$|\s/g,'')
 if(/^[+-]?\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(raw))raw=raw.replace(/\./g,'')
 raw=raw.replace(',','.')
 if(!/^[-+]?\d{1,10}(?:\.\d{1,2})?$/.test(raw))throw Error('Valor inválido ou ambíguo em '+date+'.')
 const cents=Math.round(Number(raw)*100)
 if(!cents||!title.trim()||!/^(19|20)\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)
  throw Error('Confira data, descrição e valor em '+date+'.')
 return {date,title:title.trim(),cents,ref:JSON.stringify([date,cents,(id.trim()||title.trim()).slice(0,120)])}
}
export function statement(text:string):BankRow[]{
 const clean=text.trim()
 if(/<STMTTRN>/i.test(clean)){
  const currency=clean.match(/<CURDEF>\s*([a-z]{3})/i)?.[1]
  if(currency&&currency.toUpperCase()!=='BRL')throw Error('Somente extratos em reais (BRL) são aceitos.')
  return clean.split(/<STMTTRN>/i).slice(1).map(block=>{
   const get=(s:string)=>block.match(new RegExp('<'+s+'>([^<\\r\\n]*)','i'))?.[1].trim()||''
   return row(get('DTPOSTED').slice(0,8).replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3'),get('MEMO')||get('NAME')||get('TRNTYPE'),get('TRNAMT'),get('FITID'))
  })
 }
 const [header,...lines]=clean.split(/\r?\n/)
 const sep=header.includes(';')?';':header.includes('\t')?'\t':','
 const cols=fields(header,sep).map(s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''))
 const d=cols.findIndex(s=>['date','data'].includes(s)),t=cols.findIndex(s=>['descricao','description','historico','titulo','title','memo'].includes(s)),v=cols.findIndex(s=>['valor','amount','value'].includes(s))
 if(Math.min(d,t,v)<0)throw Error('O CSV precisa de Data, Descrição e Valor.')
 return lines.filter(l=>l.trim()).map(l=>{
  const a=fields(l,sep)
  if(a.length!==cols.length)throw Error('Colunas inconsistentes. Use ponto e vírgula como separador para valores com vírgula.')
  return row(a[d],a[t],a[v],a[cols.indexOf('id')])
 })
}


const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
export type Candidate=Entry & {settled:boolean}
export type Decision={row:BankRow,options:Candidate[],exact?:Candidate,reason:string,blocked:boolean}
export function reconcile(rows:BankRow[],lines:Candidate[],known:string[],reserved:string[]):Decision[]{
 const existing=new Set(known)
 const used=new Set(reserved)
 const matches=rows.map(row=>{
  const title=norm(row.title)
  const payment=/\b(fatura|pgto cartao|pagamento cartao|pagto cartao|pagamento de cartao)\b/.test(title)
  const transfer=/\b(transferencia entre contas|transferencia interna|resgate|estorno|reembolso|devolucao|saldo anterior)\b/.test(title)
  const options=lines.filter(e=>Math.abs(Date.parse(e.date)-Date.parse(row.date))<=3*86400000&&
   (e.cents===Math.abs(row.cents)||payment&&e.id.startsWith('card:')&&e.cents>=Math.abs(row.cents))&&
   (e.kind==='income')===(row.cents>0)&&(!payment||e.id.startsWith('card:')))
  const available=options.filter(e=>(!used.has(e.id)||payment&&e.id.startsWith('card:'))&&!e.settled)
  const strong=available.filter(e=>e.date===row.date&&(norm(e.title)===title||payment&&e.id.startsWith('card:')))
  return {row,options,strong,transfer,payment}
 })
 const freq=new Map<string,number>()
 for(const {strong,row} of matches)if(!existing.has(row.ref))for(const e of strong)freq.set(e.id,(freq.get(e.id)||0)+1)
 return matches.map(({row,options,strong,transfer,payment})=>{
  if(existing.has(row.ref))return {row,options:[],reason:'Já registrado',blocked:true}
  const exact=strong.length===1&&freq.get(strong[0].id)===1&&!transfer?strong[0]:undefined
  if(exact)return {row,options,exact,reason:'Correspondência única',blocked:true}
  if(payment)return {row,options,reason:'Pagamento de fatura · confira o cartão',blocked:true}
  if(transfer)return {row,options,reason:'Transferência ou crédito · revisar fora da importação',blocked:true}
  if(options.length)return {row,options,reason:'Valor semelhante em até 3 dias · revisar',blocked:true}
  return {row,options,reason:'Sem correspondência',blocked:false}
 })
}
