import api from './ApiService'
export type ForecastDay={date:string,min:number,max:number,precip:number,code:number}
export type Weather={current:number,days:ForecastDay[],place:string,origin:string,at:string}
const fallback={lat:-23.5505,lon:-46.6333,place:'São Paulo'}
const label=(code:number)=>code===0?'céu aberto':code<=3?'nublado':code<=48?'neblina':code<=57?'garoa':code<=67?'chuva':code<=77?'frio e neve':code<=82?'pancadas de chuva':'tempestade'
export const weatherLabel=label
const apiBase=import.meta.env.VITE_API_URL||(import.meta.env.DEV?'http://localhost:5057/api/v1':'/api/v1')
function placeName(data:{locality?:string,city?:string,principalSubdivision?:string}){const area=(data.locality||data.city||data.principalSubdivision||'').trim(),region=(data.principalSubdivision||'').trim();return area&&region&&area.toLocaleLowerCase('pt-BR')!==region.toLocaleLowerCase('pt-BR')?`${area}, ${region}`:area}
async function reversePlace(lat:number,lon:number){
 const params=new URLSearchParams({lat:String(lat),lon:String(lon)})
 try{const response=await fetch(`${apiBase}/weather/place?${params}`,{headers:{Authorization:`Bearer ${api.getToken()||''}`},signal:AbortSignal.timeout(7000)});if(response.ok){const data=await response.json();if(typeof data.place==='string'&&data.place.trim())return data.place.trim()}}catch{/* Try the public location source below. */}
 try{const response=await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=pt`,{signal:AbortSignal.timeout(6000)});if(response.ok)return placeName(await response.json())}catch{/* Keep the device location label when lookup fails. */}
 return ''
}
export async function forecast(city?:string):Promise<Weather>{
 let point:{lat:number,lon:number,place:string,origin:string}={...fallback,origin:'Referência padrão'}
 if(city){const r=await fetch('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(city)+'&count=1&language=pt&format=json');const x=await r.json(),p=x.results?.[0];if(!p)throw Error('Cidade não encontrada.');point={lat:p.latitude,lon:p.longitude,place:[p.name,p.admin2||p.admin1].filter(Boolean).join(', '),origin:'Cidade escolhida'}}
 else {const pos=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{timeout:12000,maximumAge:600000,enableHighAccuracy:true}));point={lat:pos.coords.latitude,lon:pos.coords.longitude,place:'Localização atual',origin:'Localização do aparelho'};const name=await reversePlace(point.lat,point.lon);if(name)point.place=name}
 const url=`https://api.open-meteo.com/v1/forecast?latitude=${point.lat}&longitude=${point.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&forecast_days=6&timezone=auto`
 const r=await fetch(url,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('weather');const x=await r.json()
 return {current:x.current.temperature_2m,place:point.place,origin:point.origin,at:x.current.time,days:x.daily.time.map((date:string,i:number)=>({date,min:x.daily.temperature_2m_min[i],max:x.daily.temperature_2m_max[i],precip:x.daily.precipitation_probability_max[i]||0,code:x.daily.weather_code[i]}))}
}
export function weatherSummary(w:Weather){
 const [today,tomorrow]=w.days
 if(!today)return 'Previsão indisponível.'
 if(tomorrow&&tomorrow.max-today.max>=4)return `Olha, vai esquentar amanhã, com máxima perto de ${Math.round(tomorrow.max)}°C.`
 if(tomorrow&&today.max-tomorrow.max>=4)return `Olha, vai esfriar amanhã, com máxima perto de ${Math.round(tomorrow.max)}°C.`
 if(tomorrow&&tomorrow.precip>=60&&today.precip<60)return 'Olha, a chuva aumenta amanhã. Vale sair preparado.'
 if(today.precip>=60)return 'Hoje tem boa chance de chuva. Vale levar guarda-chuva.'
 return `Hoje fica ${label(today.code)}, entre ${Math.round(today.min)}°C e ${Math.round(today.max)}°C.`
}
