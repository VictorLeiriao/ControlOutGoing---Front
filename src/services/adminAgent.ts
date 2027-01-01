import api from './ApiService'

export type AdminState={admin:boolean,contextUpdatedAt?:string,threads?:number}
export type AdminRequest={id:string,body:string,state:'queued'|'running'|'completed'|'failed',reply?:string,threadId?:string,createdUtc:string,updatedUtc:string}
export const adminState=()=>api.authenticatedRequest<AdminState>('/admin-agent/me')
export const adminRequests=()=>api.authenticatedRequest<AdminRequest[]>('/admin-agent/requests')
export const sendAdminRequest=(text:string)=>api.authenticatedRequest<{id:string,state:string}>('/admin-agent/requests',{method:'POST',body:JSON.stringify({text})})
