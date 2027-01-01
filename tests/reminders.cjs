const assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript')
const modules={}
function load(name){
 if(modules[name])return modules[name]
 const result={};modules[name]=result
 const code=ts.transpileModule(fs.readFileSync('src/services/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
 new Function('exports','require',code)(result,key=>key==='./planning'?load('planning'):{})
 return result
}
const {projectBills}=load('billReminders')
const ledger={expenses:[{id:1,description:'Boleto',date:'2028-01-20',value:100,paymentMethod:'boleto',dueDate:'2028-02-01',idDebited:1},{id:2,description:'Compra',date:'2028-01-20',value:80,paymentMethod:'card',dueDate:'2028-02-05',idDebited:3}],incomes:[],investments:[]}
const plan=[{month:'2028-01',balance:0,reserve:0,budgets:[],cards:[{id:3,name:'Cartão',close:24,due:5,limit:10000}]}]
const bills=[{id:'luz',title:'Luz',date:'2028-01-31',cents:2000,kind:'expense',monthly:true}]
const docs={'financeReconciliation.2028-02-01':[{id:'p',kind:'payment',target:'card:3',cents:3000,date:'2028-02-02',memo:''}]}
const read=name=>docs[name]||[]
let rows=projectBills('2028-01-30',plan,bills,ledger,read)
assert.equal(rows.find(r=>r.id==='expense:1').date,'2028-02-01')
assert.equal(rows.find(r=>r.id==='card:3').cents,5000)
assert.equal(rows.filter(r=>r.id==='bill:luz').length,2)
assert.equal(rows.find(r=>r.id==='bill:luz'&&r.date.startsWith('2028-02')).date,'2028-02-29')
docs['financePaid.2028-02-01']=['expense:1'];docs['financeReconciliation.2028-02-01'][0].cents=8000
rows=projectBills('2028-01-30',plan,bills,ledger,read)
assert.equal(rows.some(r=>r.id==='expense:1'||r.id==='card:3'),false)
assert.equal(projectBills('2028-03-05',[],[],{expenses:[],incomes:[],investments:[]},()=>[]).length,0)
console.log('Bill reminders projection OK: month boundary, recurring leap day, grouped card, partial payments and paid exclusion.')
