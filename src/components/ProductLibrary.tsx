import {useState} from 'react'
import type {Food} from './Diary'
import {labels} from '../services/nutrients'
import {assignBarcode} from '../services/productLibrary'
export default function ProductLibrary({foods,save}:{foods:Food[],save:(foods:Food[])=>boolean}){
 const [selected,select]=useState(''),[code,setCode]=useState(''),[msg,status]=useState('')
 const [left,setLeft]=useState(''),[right,setRight]=useState('')
 const first=left===''?undefined:foods[Number(left)],second=right===''?undefined:foods[Number(right)]
 const options=<><option value="">Selecione um produto</option>{foods.map((f,i)=><option key={i} value={i}>{f.name}</option>)}</>
 return <details className="rounded-2xl border bg-white p-4 space-y-3"><summary className="font-semibold">Produtos salvos · códigos e comparação</summary>
 <p>Os códigos ficam nos favoritos sincronizados e podem ser consultados em Escanear produto.</p>
 <form className="space-y-2" onSubmit={e=>{e.preventDefault();try{if(selected==='')throw Error('Selecione um produto.');if(save(assignBarcode(foods,Number(selected),code)))status('Código atualizado.')}catch(err){status((err as Error).message)}}}>
 <label className="block">Produto para vincular código<select className="input w-full" required value={selected} onChange={e=>{select(e.target.value);setCode(foods[Number(e.target.value)]?.barcode||'');status('')}}>{options}</select></label>
 <label className="block">Código salvo<input className="input w-full" inputMode="numeric" maxLength={14} value={code} onChange={e=>setCode(e.target.value)}/></label>
 <p className="text-sm">Deixe vazio para remover o vínculo. Um código pode identificar apenas um produto salvo.</p>
 <button className="btn btn-secondary p-3">Salvar código</button><p role="status">{msg}</p></form>
 <h2 className="font-semibold">Comparar nutrientes por 100 g</h2>
 <p className="text-sm">Compare produtos cuja tabela esteja em gramas. Valores desconhecidos aparecem como Sem dado. Produtos com tabela por volume precisam ser convertidos pelo peso indicado pelo fabricante.</p>
 <label className="block">Primeiro produto<select className="input w-full" value={left} onChange={e=>setLeft(e.target.value)}>{options}</select></label>
 <label className="block">Segundo produto<select className="input w-full" value={right} onChange={e=>setRight(e.target.value)}>{options}</select></label>
 {first&&second&&<div className="overflow-x-auto"><table className="w-full text-sm"><caption className="text-left py-2">Quantidade em 100 g de cada produto</caption><thead><tr><th className="text-left">Nutriente</th><th>{first.name}</th><th>{second.name}</th></tr></thead><tbody>{labels.map((label,i)=><tr className="border-t" key={label}><th className="text-left py-2 font-normal">{label}</th>{[first,second].map((f,j)=><td className="text-right px-2" key={j}>{f.v[i]==null||!Number.isFinite(f.v[i])?'Sem dado':f.v[i]!.toLocaleString('pt-BR',{maximumFractionDigits:2})}</td>)}</tr>)}</tbody></table><p className="text-xs mt-2">{first.name} · {first.source||'Fonte não informada'}{first.estimated?' · estimativa':''}<br/>{second.name} · {second.source||'Fonte não informada'}{second.estimated?' · estimativa':''}</p></div>}
 </details>
}
