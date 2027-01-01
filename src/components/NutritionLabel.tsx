import {barcodeKey,findBarcode} from '../services/productLibrary'
import {useState} from 'react'
import type {Food} from './Diary'
import {labels} from '../services/nutrients'
import {labelValues,normalizeLabel} from '../services/nutritionLabel'
import api from '../services/ApiService'
type LabelResponse={found:boolean,text?:string,source?:string,name?:string,portionG?:number,energyKcal?:number,proteinG?:number,carbohydrateG?:number,fatG?:number,fiberG?:number,sodiumMg?:number,sugarsG?:number,addedSugarsG?:number,freeSugarsG?:number}
export default function NutritionLabel({foods,save}:{foods:Food[],save:(foods:Food[])=>boolean}){
 const [text,setText]=useState(''),[name,setName]=useState(''),[portion,setPortion]=useState('100')
 const [barcode,setBarcode]=useState('')
 const [column,setColumn]=useState(0),[values,setValues]=useState<(number|null)[]>(labels.map(()=>null))
 const [busy,setBusy]=useState(false),[msg,status]=useState(''),[review,setReview]=useState(false)
 async function analyzePhoto(file:File){
  setBusy(true);setReview(false);setText('');setName('');setBarcode('');setPortion('100');setValues(labels.map(()=>null));status('Analisando foto com IA local…')
  try{
   const image=await createImageBitmap(file),canvas=document.createElement('canvas')
   const scale=Math.min(1,2400/Math.max(image.width,image.height))
   canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale)
   canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height);image.close()
   let encoded=''
   for(const quality of [.85,.75,.65]){encoded=canvas.toDataURL('image/jpeg',quality).split(',')[1];if(encoded.length<=2_650_000)break}
   if(encoded.length>2_650_000){const resized=document.createElement('canvas');const ratio=1800/Math.max(canvas.width,canvas.height);resized.width=Math.round(canvas.width*ratio);resized.height=Math.round(canvas.height*ratio);resized.getContext('2d')!.drawImage(canvas,0,0,resized.width,resized.height);encoded=resized.toDataURL('image/jpeg',.72).split(',')[1]}
   let ai:LabelResponse|null=null
   if(encoded.length<=2_650_000)ai=await api.authenticatedRequest<LabelResponse>('/personal/nutrition-label',{method:'POST',body:JSON.stringify({image:encoded}),signal:AbortSignal.timeout(65000)}).catch(()=>null)
   if(ai?.text)setText(ai.text)
   if(ai?.found){
    const vals=[ai.energyKcal,ai.proteinG,ai.carbohydrateG,ai.fatG,ai.fiberG,null,ai.sodiumMg,null,null,ai.sugarsG,ai.addedSugarsG,ai.freeSugarsG,null,null,null,null,null].map(v=>typeof v==='number'&&Number.isFinite(v)?v:null)
    setName(ai.name||'');setPortion(ai.portionG?String(ai.portionG):'100');setValues(vals);setColumn(0)
    status('IA local sugeriu os valores. Confira texto, coluna e porção no rótulo antes de salvar.');return
   }
   if(ai?.text){const vals=labelValues(ai.text,0);if(vals.some(v=>v!==null)){setValues(vals);setColumn(0);status('O servidor leu o texto, mas a IA não conseguiu interpretar a tabela. Confira a primeira coluna e a porção.');return}}
   status('Tentando o leitor deste aparelho…')
   const {readDocument}=await import('../services/documentReader')
   const result=await readDocument(file)
   setText(result.text);setValues(labelValues(result.text,0));setColumn(0)
   status(result.text?'Leitura no aparelho concluída. Confira coluna, porção e valores.':'Não encontrei texto suficiente. Tente uma foto mais próxima e nítida ou preencha manualmente.')
  }catch(err){status(err instanceof Error?err.message:'Não foi possível ler a foto. Tente outra imagem ou preencha manualmente.')}
  finally{setBusy(false)}
 }
 return <details className="rounded-2xl border bg-white p-4 space-y-3">
 <summary className="font-semibold cursor-pointer">Cadastrar produto pela tabela nutricional</summary>
 <p className="text-sm">Fotografe a tabela de perto, com cabeçalhos e porção legíveis. A IA local no servidor tenta primeiro; se falhar, o leitor deste aparelho assume. O texto reconhecido fica disponível abaixo para conferência. Revise os valores antes de salvar.</p>
 <label className="block">Foto da tabela nutricional<input className="block w-full" type="file" accept="image/*" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void analyzePhoto(file)}}/></label>
 <details><summary>Texto reconhecido ou preenchimento manual</summary><textarea className="input w-full" aria-label="Texto da tabela" rows={6} value={text} onChange={e=>{setText(e.target.value);setReview(false)}}/>
 <button className="btn btn-secondary p-2" type="button" onClick={()=>{setValues(labelValues(text,column));setReview(false)}}>Ler valores do texto</button></details>
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();try{
  const clean=name.trim();if(!clean)throw Error('Informe o nome do produto.')
  if(foods.some(f=>f.name.trim().toLocaleLowerCase()===clean.toLocaleLowerCase()))throw Error('Já existe um favorito com esse nome. Use marca ou apresentação para diferenciar.')
  if(barcode&&!barcodeKey(barcode))throw Error('Confira o código de barras.')
  if(barcode&&findBarcode(foods,barcode).length)throw Error('Esse código já pertence a um produto salvo.')
  const v=normalizeLabel(values,Number(portion));if(!review)throw Error('Confira os valores e confirme a revisão.')
  if(save([...foods,{name:clean,v,barcode:barcode||undefined,source:'Tabela nutricional · revisada pelo usuário'}])){status('Produto salvo nos favoritos e disponível na busca.');setName('');setBarcode('');setReview(false)}
 }catch(err){status((err as Error).message)}}}>
 <label className="block">Nome do produto e marca<input className="input w-full" required maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
 <label className="block">Código de barras do produto (opcional)<input className="input w-full" inputMode="numeric" maxLength={14} value={barcode} onChange={e=>setBarcode(e.target.value.trim())}/></label>
 <label className="block">Coluna de valores da foto<select className="input" value={column} onChange={e=>{const c=Number(e.target.value);setColumn(c);setValues(labelValues(text,c));setReview(false)}}><option value={0}>Primeira coluna numérica</option><option value={1}>Segunda coluna numérica</option></select></label>
 <label className="block">Quantidade correspondente à coluna (g)<input className="input" type="number" min="0.1" max="10000" step="any" required value={portion} onChange={e=>{setPortion(e.target.value);setReview(false)}}/></label>
 <p className="text-sm">Use uma tabela em gramas. Se a coluna for por 100 g, mantenha 100. Se for por porção, informe o peso em gramas dessa porção. Ignore a coluna %VD. Ao salvar, convertemos para 100 g. Tabelas somente em ml precisam do peso equivalente informado pelo fabricante. Campos vazios permanecem desconhecidos.</p>
 <div className="grid grid-cols-2 gap-2">{labels.map((label,i)=><label className="min-w-0 text-sm" key={label}>{label}<input className="input w-full" type="number" min="0" step="any" placeholder="Sem dado" value={values[i]??''} onChange={e=>{setValues(values.map((v,k)=>k===i?(e.target.value===''?null:Number(e.target.value)):v));setReview(false)}}/></label>)}</div>
 <label className="flex gap-2"><input type="checkbox" checked={review} required onChange={e=>setReview(e.target.checked)}/>Conferi os valores, a coluna e a quantidade com a tabela original</label>
 <button className="btn btn-primary p-3" disabled={busy}>Salvar produto</button>
 </form><p role="status">{msg}</p>
 </details>
}

