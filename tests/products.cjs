const {buildSync}=require('esbuild'),assert=require('node:assert/strict')
const m={};new Function('module',buildSync({entryPoints:['src/services/productLibrary.ts'],bundle:true,platform:'node',write:false}).outputFiles[0].text)(m)
const {barcodeKey,findBarcode,assignBarcode}=m.exports
assert.equal(barcodeKey('123'),null)
assert.equal(barcodeKey('0123456789012'),barcodeKey('123456789012'))
const foods=[{name:'A',v:[100,null,20],barcode:'123456789012'},{name:'B',v:[0,0,null]}]
assert.equal(findBarcode(foods,'0123456789012')[0].name,'A')
assert.throws(()=>assignBarcode(foods,1,'0123456789012'))
const saved=assignBarcode(foods,1,'87654321')
assert.equal(findBarcode(saved,'87654321')[0].name,'B')
assert.equal(findBarcode([...foods,foods[0]],'123456789012').length,2)
assert.equal(assignBarcode(saved,1,'')[1].barcode,undefined)
assert.equal(foods[1].barcode,undefined)
console.log('Barcode identity, duplicate guard, ambiguity, clear and immutability OK')
