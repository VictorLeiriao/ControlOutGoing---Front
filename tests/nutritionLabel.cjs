const {buildSync}=require('esbuild')
const assert=require('node:assert/strict')
const {outputFiles}=buildSync({entryPoints:['src/services/nutritionLabel.ts'],bundle:true,platform:'node',write:false})
const m={};new Function('module',outputFiles[0].text)(m)
const {labelValues,normalizeLabel}=m.exports
const text=`INFORMAÇÃO NUTRICIONAL
Porções por embalagem 10
Porção 30 g
100 g 30 g %VD
Valor energético 400 kcal 120 kcal 6%
Carboidratos 60 g 18 g 6%
Açúcares totais 20 g 6 g
Açúcares adicionados 10 g 3 g 6%
Proteínas 8 g 2,4 g 5%
Gorduras totais 15 g 4,5 g 7%
Gorduras saturadas 5 g 1,5 g 8%
Sódio 300 mg 90 mg 5%`
const first=labelValues(text,0),second=labelValues(text,1)
assert.equal(first[0],400);assert.equal(second[0],120)
assert.equal(second[1],2.4);assert.equal(second[9],6)
assert.equal(second[10],3);assert.equal(second[11],null)
assert.equal(second[7],90)
assert.deepEqual(normalizeLabel(second,30),first)
assert.equal(labelValues('Sódio 0,3 g',0)[7],300)
assert.equal(labelValues('Açúcares totais < 0,5 g',0)[9],null)
assert.throws(()=>normalizeLabel(first,0))
assert.throws(()=>normalizeLabel(first,1))
const bad=[...first];bad[10]=50;assert.throws(()=>normalizeLabel(bad,100))
assert.equal(labelValues('Valor energético 100 kJ',0)[0],null)
console.log('Nutrition label OK: columns, portions, sugar types, units, missing data and validation.')
