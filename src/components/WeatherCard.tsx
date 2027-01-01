import {useEffect,useState} from 'react'
import {forecast,weatherLabel,Weather,weatherSummary} from '../services/weather'
const card='rounded-2xl border border-slate-200 bg-white p-4 sm:p-5'
const fmt=(d:string)=>new Date(d+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'})
export default function WeatherCard(){
 const [data,set]=useState<Weather>(),[error,status]=useState(false)
 const [city,write]=useState(''),[message,tell]=useState('')
 async function load(place?:string){try{tell('Consultando…');const v=await forecast(place);set(v);status(false);tell('')}catch{status(true);tell('Localização indisponível. Escolha sua cidade ou tente novamente.')}}
 useEffect(()=>{void load()},[])
 return <section className={card} aria-label="Previsão do tempo">
  <div className="flex justify-between gap-3 items-start"><div className="min-w-0"><h2 className="font-semibold">Clima{data?' · '+data.place:''}</h2>{data&&<p className="text-sm text-teal-800 mt-1">{weatherSummary(data)}</p>}</div>{data&&<b className="text-2xl shrink-0">{Math.round(data.current)}°C</b>}</div>
  {(error||message)&&<p role="status" className="text-sm text-amber-800 mt-2">{message}</p>}
  <details className="mt-3 border-t pt-2 text-sm">
   <summary className="cursor-pointer text-teal-800 font-medium py-1">Ver próximos dias e ajustar local</summary>
   <p className="text-xs text-slate-600 mt-2">{data?data.origin+' · Open-Meteo · '+data.at:'Dados Open-Meteo'}</p>
   <form className="flex flex-wrap gap-2 mt-2" onSubmit={e=>{e.preventDefault();if(city.trim())void load(city.trim())}}><input className="border rounded-lg p-2 min-w-0 flex-1" aria-label="Cidade para previsão" placeholder="Cidade, ex. Campo Limpo" value={city} onChange={e=>write(e.target.value)}/><button className="btn btn-secondary p-2">Usar cidade</button><button type="button" className="btn btn-secondary p-2" onClick={()=>void load()}>Usar localização atual</button></form>
   {data?.place==='Localização atual'&&<p role="status" className="text-sm text-amber-800 mt-2">Não consegui identificar o nome desta localização. Escolha sua cidade para mostrar o nome.</p>}
   {data&&<div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-4">{data.days.map((d,i)=><div className="rounded-xl bg-slate-50 p-2 text-xs" key={d.date}><b className="capitalize">{i===0?'Hoje':fmt(d.date)}</b><p className="mt-1">{weatherLabel(d.code)}</p><p>{Math.round(d.min)}° / {Math.round(d.max)}°</p><p className="text-blue-700">Chuva {d.precip}%</p></div>)}</div>}
   <p className="text-[11px] text-slate-500 mt-3">A previsão pode variar entre serviços e pontos próximos. Confira o local exibido.</p>
  </details>
 </section>
}
