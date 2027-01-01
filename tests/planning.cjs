const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('fs')
function load(name){
 const code=fs.readFileSync('src/services/'+name+'.ts','utf8')
 const out=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}})
 const result={}
 new Function('exports','require',out.outputText)(result,()=>({}))
 return result
}
const {calendar,planFor,monthRows,totals,part,invoice,subscriptions}=load('planning')
const {statement}=load('statement')
const card={id:3,name:'Teste',close:24,due:5,limit:50000}
const base=planFor([],'2028-02')
const plan={...base,cards:[card],balance:2345,reserve:100}
assert.equal(planFor([plan],'2028-03').balance,0)
assert.equal(planFor([plan],'2028-03').reserve,100)
assert.equal(invoice('2027-12-25',card).due,'2028-02-05')
assert.equal(invoice('2028-01-24',card).due,'2028-02-05')
assert.equal(invoice('2028-01-25',card).due,'2028-03-05')
const ledger={expenses:['2027-12-25','2028-01-24','2028-01-25'].map((date,id)=>({date,id,idDebited:3,description:'Compra',value:101.35})),incomes:[{id:10,date:'2028-01-31',value:500,isRecurring:true}],investments:[]}
const rows=calendar('2028-02',plan,[{date:'2027-12-30',id:'x',title:'Luz',kind:'expense',cents:1000,monthly:true}],ledger)
assert.equal(rows.length,3)
assert.equal(rows[0].cents,20270)
assert.equal(rows[1].date,'2028-02-29')
assert.equal(totals(rows).net,28730)
assert.equal(monthRows(ledger.incomes,'2028-03')[0].date,'2028-03-31')
assert.equal(subscriptions(ledger,'2028-02').length,0)
assert.deepEqual([0,1,2].map(i=>part(100,3,i)),[34,33,33])
assert.equal(statement('Data;Descrição;Valor\n21/01/2028;"Loja; A";-1.234,56')[0].cents,-123456)
assert.equal(statement('date,title,amount\n2028-01-21,"Loja, B",15.01')[0].cents,1501)
assert.equal(statement('<STMTTRN><DTPOSTED>202801211200<TRNAMT>-22.34<NAME>Mercado<FITID>id')[0].cents,-2234)
assert.throws(()=>statement('date,title,amount\n2028-02-30,x,12'))
assert.throws(()=>statement('date,title,amount\n2028-01-21,x,-12,30'))
assert.throws(()=>statement('<CURDEF>USD<STMTTRN><DTPOSTED>20280121<TRNAMT>-22.34<NAME>Mercado'))
console.log('Planning, calendar, invoices, installments, CSV and OFX OK')


const {reconcile}=load('statement')
const {remaining,bankCandidates,dueOn}=load('planning')
const dated={expenses:[
 {id:7,date:'2028-01-02',description:'Mercado',paymentMethod:'card',dueDate:'2028-02-05',value:32,idDebited:3},
 {id:8,date:'2028-02-01',description:'Pix',paymentMethod:'pix',dueDate:'2028-02-03',value:7,idDebited:3},
 {id:9,date:'2028-01-10',description:'Curso',paymentMethod:'boleto',dueDate:'2028-01-31',value:15,idDebited:1,isRecurring:true},
 {id:10,date:'2028-01-09',description:'Mercado',paymentMethod:'card',dueDate:'2028-02-05',value:12,idDebited:3}
],incomes:[],investments:[]}
const feb=calendar('2028-02',plan,[],dated)
assert.equal(feb.length,3)
assert.equal(feb[0].method,'pix')
assert.equal(feb[1].cents,4400)
assert.equal(feb[1].items.length,2)
assert.equal(remaining(feb[1],['item:expense:7'],[]),1200)
assert.equal(remaining(feb[1],['card:3'],[]),0)
assert.equal(feb[2].date,'2028-02-29')
assert.equal(dueOn({...dated.expenses[2],startDate:'2028-01-10',date:'2028-02-10'}),'2028-02-29')
const changes=[{target:'card:3',kind:'payment',cents:3000},{target:'card:3',kind:'credit',cents:400},{target:'card:3',kind:'fee',cents:150}]
const modified=calendar('2028-02',plan,[],dated,changes)
assert.equal(modified[1].cents,4150)
assert.equal(remaining(modified[1],[],changes),1150)
const bank=statement('Data;Descrição;Valor;ID\n05/02/2028;PAGAMENTO FATURA;-44;f\n29/02/2028;Curso;-15;a\n03/02/2028;Papelaria;-8;b')
const cand=bankCandidates('2028-02',dated,feb,[],[],1,[card])
const choices=reconcile(bank,cand,[],[])
assert.equal(choices[0].exact.id,'card:3')
const partial=statement('Data;Descrição;Valor;ID\n05/02/2028;PAGAMENTO FATURA;-20;p1\n05/02/2028;PAGAMENTO FATURA;-24;p2')
const partialChoices=reconcile(partial,cand,[],[])
assert.equal(partialChoices[0].options[0].id,'card:3')
assert.equal(partialChoices[1].options[0].id,'card:3')
assert.equal(reconcile(partial.slice(1),cand,[],['card:3'])[0].options[0].id,'card:3')
assert.equal(choices[1].exact.id,'expense:9')
assert.equal(choices[2].blocked,false)
assert.equal(reconcile(bank,[],[],[])[0].blocked,true)
assert.equal(reconcile([...bank,{...bank[1],ref:'d'}],cand,[],[])[1].exact,undefined)
assert.equal(reconcile(bank,cand,[bank[2].ref],[])[2].blocked,true)
assert.equal(reconcile(bank,cand,[],['expense:9'])[1].exact,undefined)
console.log('Payment groups, due dates, monthly charges, partial payments, credits, fees and statement matching OK')
