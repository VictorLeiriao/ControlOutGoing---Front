export const moduleNames={
 finance:'Finanças',family:'Família',focus:'Trabalho e estudo',agenda:'Agenda',
 health:'Saúde, nutrição e treinos',trader:'Acompanhamento de ativos',goals:'Metas e resumo semanal',notes:'Anotações'
} as const
export type ModuleId=keyof typeof moduleNames
export type Modules=Record<ModuleId,boolean>
export const defaultModules:Modules={finance:true,family:true,focus:true,agenda:true,health:true,trader:true,goals:true,notes:true}
export const moduleForPath=(path:string):ModuleId|undefined=>{
 if(path==='/familia')return 'family'
 if(path==='/foco')return 'focus'
 if(path==='/agenda')return 'agenda'
 if(['/nutricao','/treinos','/saude'].includes(path))return 'health'
 if(path==='/trader')return 'trader'
 if(['/metas','/semana'].includes(path))return 'goals'
 if(path==='/notas')return 'notes'
 if(['/dashboard','/planejamento','/expenses','/income','/investments','/patrimonio','/expense-categories','/debited','/income-types','/investment-types'].includes(path))return 'finance'
}
export const enabled=(settings:Partial<Modules>,module:ModuleId)=>settings[module]!==false
