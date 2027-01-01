import type {Goal} from './pocket'

export const monthlyRate=0.06
export const maxPurchaseValue=1_000_000_000_000
export type PurchaseProjection={months:number|null, balance:number, contributions:number, yield:number, reached:boolean}
export type PurchaseMilestone={percent:25|50|75|100,months:number|null}

export function purchaseGoalError(goal:Goal,at=new Date()):string|null {
 if(!Number.isFinite(goal.target)||goal.target<=0||goal.target>maxPurchaseValue)return 'Informe um objetivo entre R$ 0,01 e R$ 1 trilhão.'
 if(!Number.isFinite(goal.amount)||goal.amount<0||goal.amount>maxPurchaseValue)return 'Informe um valor já reservado válido.'
 if(!Number.isFinite(goal.deposit)||goal.deposit<0||goal.deposit>maxPurchaseValue)return 'Informe um aporte mensal válido.'
 if(goal.birthDate){
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(goal.birthDate)
  if(!match)return 'Confira a data de nascimento.'
  const date=new Date(Number(match[1]),Number(match[2])-1,Number(match[3]),12)
  const today=new Date(at.getFullYear(),at.getMonth(),at.getDate(),12)
  if(date.getFullYear()!==Number(match[1])||date.getMonth()!==Number(match[2])-1||date.getDate()!==Number(match[3])||date>today)return 'Confira a data de nascimento.'
 }
 return null
}

export function projectPurchase(goal:Goal):PurchaseProjection {
 const target=Number(goal.target), current=Number(goal.amount), monthly=Number(goal.deposit)
 if(!Number.isFinite(target)||target<=0||!Number.isFinite(current)||current<0||!Number.isFinite(monthly)||monthly<0)
  return {months:null,balance:0,contributions:0,yield:0,reached:false}
 if(current>=target)return {months:0,balance:current,contributions:current,yield:0,reached:true}
 let balance=current
 for(let months=1;months<=1200;months++){
  balance=balance*(1+monthlyRate)+monthly
  if(!Number.isFinite(balance))break
  if(balance>=target)return {months,balance,contributions:current+monthly*months,yield:balance-current-monthly*months,reached:true}
 }
 return {months:null,balance:current,contributions:current,yield:0,reached:false}
}

export function purchaseMilestones(goal:Goal):PurchaseMilestone[]{
 return ([25,50,75,100] as const).map(percent=>({percent,months:projectPurchase({...goal,target:goal.target*percent/100}).months}))
}

export function monthsWithoutYield(goal:Goal):number|null {
 if(!Number.isFinite(goal.target)||goal.target<=0||!Number.isFinite(goal.amount)||goal.amount<0||!Number.isFinite(goal.deposit)||goal.deposit<0)return null
 if(goal.amount>=goal.target)return 0
 if(goal.deposit===0)return null
 const months=Math.ceil((goal.target-goal.amount)/goal.deposit)
 return Number.isSafeInteger(months)&&months<=1200?months:null
}

export function projectedDate(months:number,from=new Date()){
 const d=new Date(from.getFullYear(),from.getMonth()+months,1)
 return d
}

export function ageAt(birthDate:string,at:Date){
 const birth=new Date(birthDate+'T12:00:00')
 if(Number.isNaN(birth.getTime())||birth>at)return null
 let age=at.getFullYear()-birth.getFullYear()
 if(at.getMonth()<birth.getMonth()||(at.getMonth()===birth.getMonth()&&at.getDate()<birth.getDate()))age--
 return age
}
