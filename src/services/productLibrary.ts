import type {Food} from '../components/Diary'
export function barcodeKey(value:string){
 const code=value.trim()
 return /^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)?code.padStart(14,'0'):null
}
export function findBarcode(foods:Food[],code:string){
 const key=barcodeKey(code)
 return key?foods.filter(f=>f.barcode&&barcodeKey(f.barcode)===key):[]
}
export function assignBarcode(foods:Food[],index:number,code:string){
 if(!foods[index])throw Error('Selecione um produto salvo.')
 const clean=code.trim()
 if(clean&&!barcodeKey(clean))throw Error('Use 8, 12, 13 ou 14 dígitos.')
 if(clean&&foods.some((f,i)=>i!==index&&f.barcode&&barcodeKey(f.barcode)===barcodeKey(clean)))throw Error('Esse código já pertence a outro produto salvo.')
 return foods.map((f,i)=>i===index?{...f,barcode:clean||undefined}:f)
}
