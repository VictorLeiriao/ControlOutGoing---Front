const assert=require('node:assert/strict')
const {buildSync}=require('esbuild')
const bundle=buildSync({entryPoints:['src/services/expenseQuality.ts'],bundle:true,write:false,platform:'node',format:'cjs'}).outputFiles[0].text
const moduleObject={exports:{}}
new Function('module','exports',bundle)(moduleObject,moduleObject.exports)
const {expenseQuality}=moduleObject.exports
const row=(id,description,value,date='2026-12-01',extra={})=>({id,description,value,date,idDebited:1,...extra})
const normal=[row(1,'Mercado',20),row(2,'Café',10),row(3,'Ônibus',8),row(4,'Feira',25),row(5,'Padaria',12),row(6,'Farmácia',30),row(7,'Cinema',40),row(8,'Almoço',25)]
assert.deepEqual(expenseQuality(normal),[])
const duplicate=expenseQuality([...normal,row(9,'  MERCADO  ',20)])
assert.deepEqual(duplicate.filter(f=>f.kind==='duplicate').map(f=>f.id),[1,9])
assert.equal(expenseQuality([...normal,row(10,'Mercado',20,'2026-12-02')]).length,0)
assert.equal(expenseQuality([...normal,row(11,'Mercado',20,'2026-12-01',{idDebited:2})]).length,0)
assert.equal(expenseQuality([...normal,row(12,'Mercado',20,'2026-12-01',{isRecurring:true})]).length,0)
assert.equal(expenseQuality([...normal,row(13,'Carro',2000)]).some(f=>f.id===13&&f.kind==='amount'),true)
assert.equal(expenseQuality([row(14,'Erro',-1)]).some(f=>f.id===14&&f.kind==='amount'),true)
console.log('Expense quality OK')
