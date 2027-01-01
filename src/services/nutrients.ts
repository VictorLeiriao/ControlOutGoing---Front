import type {Entry} from '../components/Diary'
export const labels=['Energia (kcal)','Proteína (g)','Carboidratos (g)','Gorduras (g)','Fibras (g)','Cálcio (mg)','Ferro (mg)','Sódio (mg)','Água total (ml)',
 'Açúcares totais (g)','Açúcares adicionados (g)','Açúcares livres (g)','Gorduras saturadas (g)','Gorduras trans (g)','Potássio (mg)','Magnésio (mg)','Vitamina C (mg)']
export const recomp='Recomposição corporal'
export const base={targetKg:'',targetWaist:'',strengthDays:'2',age:'',height:'',weight:'',sex:'',level:'',goal:'Manter peso',energy:'',protein:'',water:''}
export type GoalSettings=Pick<typeof base,'energy'|'protein'>
export type Profile=typeof base & {settings?:Record<string,GoalSettings>}
export function changeGoal(p:Profile,goal:string):Profile{
 const settings={...p.settings,[p.goal]:{energy:p.energy,protein:p.protein}}
 return {...p,goal,settings,energy:settings[goal]?.energy||'',protein:settings[goal]?.protein||''}
}

// Health Canada DRI, adults 19+, maintenance. Water includes moisture in food.
export function targets(p:Profile){
 const male=p.sex==='M', age=+p.age
 const [a,h,w]= (male?[[753.07,6.50,14.10],[581.47,8.30,14.94],[1004.82,6.52,15.91]]:
 [[584.9,5.72,11.71],[575.77,6.60,12.14],[710.25,6.54,12.34]] )[[0,1,2].includes(+p.level)?+p.level:0]
 const maintenance=Math.round(a-(male?10.83:7.01)*age+h*+p.height+w*+p.weight)
 const kcal=+p.energy||Math.max(0,maintenance)
 const factor=p.goal===recomp&&+p.level>0?1.6:0.8
 const protein=+p.protein||Math.round(+p.weight*factor*10)/10
 const range=(min:number,max:number,energy:number)=>Math.round(kcal*min/energy)+'–'+Math.round(kcal*max/energy)+' g'
 return {maintenance,carbs:range(.45,.65,4),fat:range(.20,.35,9),values:[kcal,protein,null,null,male?(age>50?30:38):(age>50?21:25),
  age>70||(!male&&age>50)?1200:1000,!male&&age<=50?18:8,2000,+p.water||(male?3700:2700),
  null,kcal*.10/4,kcal*.10/4,kcal*.10/9,kcal*.01/9,3510,male?(age<=30?400:420):(age<=30?310:320),male?90:75]}
}


export const limits=[7,10,11,12,13]
export function total(rows:Entry[],i:number){
 let amount=0,missing=0
 for(const row of rows){
  const n=row.v[i]
  if(n==null||!Number.isFinite(n))missing++
  else amount+=n*row.grams/100
 }
 return {value:missing===rows.length?null:amount,missing}
}
export function openFoodFacts(n:Record<string,unknown>){
 const get=(key:string,factor=1)=>{
  const value=n[key+'_100g']
  return typeof value==='number'&&Number.isFinite(value)&&value>=0?value*factor:null
 }
 return [get('energy-kcal'),get('proteins'),get('carbohydrates'),get('fat'),get('fiber'),get('calcium',1000),get('iron',1000),get('sodium',1000),null,
 get('sugars'),get('added-sugars'),null,get('saturated-fat'),get('trans-fat'),get('potassium',1000),get('magnesium',1000),get('vitamin-c',1000)]
}
export function usdaNutrients(nutrients:{nutrientId:number,value:number}[]){
 const get=(id:number)=>{
  const value=nutrients.find(n=>n.nutrientId===id)?.value
  return value!=null&&Number.isFinite(value)&&value>=0?value:null
 }
 return [get(1008)??get(2048)??get(2047),...[1003,1005,1004,1079,1087,1089,1093,1051].map(get),
 get(2000)??get(1063),get(1235),null,...[1258,1257,1092,1090,1162].map(get)]
}
