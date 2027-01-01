const {buildSync}=require('esbuild')
const assert=require('node:assert/strict')
const {outputFiles}=buildSync({entryPoints:['src/services/dishes.ts'],bundle:true,platform:'node',write:false})
const e={}
new Function('module',outputFiles[0].text)(e)
const {dishes}=e.exports
for(const q of ['filé de frango à parmegiana','frango parmegianna','parmigiana chicken','parmejiana de frango','250 g de parmegiana de frango']){
 const f=dishes(q)[0]
 assert.equal(f.name,'Parmegiana de frango')
 assert.equal(f.v[0],292)
 assert.equal(f.v[1],20.6)
 assert.equal(f.v[9],null)
 assert.match(f.sourceUrl,/BRC0494F$/)
}
for(const q of ['nhoque com carne moída','nhoqui de carne muida','gnocchi à bolonhesa','noque bolognese','nhoqe de carne moida']){
 const f=dishes(q)[0]
 assert.equal(f.name,'Nhoque com carne moída')
 assert.equal(f.v[0],162)
 assert.equal(f.v[9],null)
 assert.match(f.sourceUrl,/BRC1026B$/)
}
assert.match(dishes('nhoque à bolonhesa sem sal')[0].sourceUrl,/BRC1027B$/)
const estimated=dishes('parmegiana de frango').find(f=>f.estimated)
assert.equal(estimated.ingredients.reduce((s,r)=>s+r.grams,0),100)
assert.equal(estimated.v[0],200.75)
assert.equal(estimated.v[4],null)
assert.equal(estimated.v[9],null)
assert.equal(dishes('leite')[0].v[9],5.05)
assert.equal(dishes('banana')[0].v[9],12.23)
assert.equal(dishes('açúcar')[0].v[10],99.8)
assert.equal(dishes('suco de laranja')[0].v[9],dishes('suco de laranja')[0].v[11])
assert.equal(dishes('café com açúcar')[0].v[10],4.99)
assert.equal(dishes('café sem açúcar')[0].v[10],0)
assert.equal(dishes('arroz integral cozido')[0].v[0],124)
assert.match(dishes('macaxeira')[0].name,/Mandioca/)
assert.match(dishes('mussarela')[0].name,/mozarela/)
assert.match(dishes('pão de sal')[0].name,/francês/)
assert.equal(dishes('desconhecidoxyz').length,0)
assert.equal(dishes('').length,0)
const recipes=[...require('node:fs').readFileSync('src/services/dishes.ts','utf8').matchAll(/^recipe\("([^"]+)"/gm)]
for(const [,name] of recipes){
 const recipe=dishes(name).find(food=>food.estimated&&food.name===name)
 assert.ok(recipe,name)
 assert.equal(recipe.v.length,17)
 assert.ok(recipe.v[0]>0)
 assert.ok(recipe.v.every(v=>v===null||Number.isFinite(v)))
}
console.log('Dishes OK: TBCA, USDA, TACO, spelling, sugar, unknown values and '+recipes.length+' recipe estimates.')
