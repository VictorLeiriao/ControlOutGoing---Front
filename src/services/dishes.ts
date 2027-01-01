import type {Food} from '../components/Diary'
import table from './taco.json'
import legacy from './dishes-usda.json'

// Nutrients follow nutrients.ts, per 100 g of edible food. No scaling by serving volume.
// NEPA/UNICAMP TACO, 4th edition, 2011. Ingredients are resolved by name, never by mutable table position.
const taco='https://nepa.unicamp.br/tabela-brasileira-de-composicao-de-alimentos-4a-edicao/'
const nutrients=(v:Food['v'])=>Array.from({length:17},(_,i)=>v[i]??null)
type Choice={food:Food,terms:string[][]}
const catalog:Choice[]=[]
const aliases:Record<string,string>={
 chicken:'frango',muida:'moido',muido:'moido',parmejiana:'parmegiana',parmeggiana:'parmegiana',parmigiana:'parmegiana',parmegiana:'parmegiana',parme:'parmegiana',
 parmigiano:'parmesao',gnocchi:'nhoque',nhoqui:'nhoque',inhoque:'nhoque',noque:'nhoque',gnocci:'nhoque',
 bolognesa:'bolonhesa',bolognese:'bolonhesa',bolonheza:'bolonhesa',boloniesa:'bolonhesa',
 estrogonoff:'estrogonofe',strogonoff:'estrogonofe',strogonofe:'estrogonofe',stroganoff:'estrogonofe',
 mussarela:'mozarela',mucarela:'mozarela',mozarella:'mozarela',mozzarella:'mozarela',
 aipim:'mandioca',macaxeira:'mandioca',jerimum:'abobora',mexerica:'tangerina',bergamota:'tangerina',
 fritas:'frita',ovos:'ovo',batatas:'batata',moida:'moido',cozida:'cozido',assada:'assado',
 empanada:'empanado',desfiada:'desfiado',grelhada:'grelhado',crua:'cru',frito:'frita',bolacha:'biscoito',
 bifes:'bife',files:'file',spaghetti:'espaguete',espaguetti:'espaguete',sucrilhos:'cereal',franceszinho:'frances'
}
const ignore=new Set(['comi','bebi','tomei','mais','um','uma','porcao','porcoes','gramas','de','da','do','dos','das','e','a','ao','o','com','no','na','g','ml'])
function terms(s:string){
 return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/^\s*\d+(?:[.,]\d+)?\s*(?:kg|ml|g|gramas?)\b/gu,' ').replace(/\bpao de sal\b|\bcacetinho\b/gu,'pao frances').replace(/\bc\/\s*/gu,'com ')
  .split(/[^a-z0-9]+/).filter(w=>w&&!ignore.has(w)).map(w=>Object.prototype.hasOwnProperty.call(aliases,w)?aliases[w]:w)
}
function index(food:Food,other:string[]=[]){
 catalog.push({food,terms:[food.name,...other].map(terms)})
}
const variants:Record<string,string[]>={
 'Arroz, tipo 1, cozido':['arroz branco','arroz branco cozido','arroz agulhinha'],
 'Feijão, carioca, cozido':['feijao cozido','feijao marrom','feijao carioquinha'],
 'Carne, bovina, acém, moído, cozido':['carne moida','carne moida cozida','carne moida refogada'],
 'Frango, filé, à milanesa':['peito de frango empanado','file de frango empanado','frango a milanesa'],
 'Frango, peito, sem pele, grelhado':['frango','peito de frango','file de frango grelhado','peito de frango grelhado','frango grelhado'],
 'Frango, peito, sem pele, cozido':['frango desfiado','peito de frango desfiado','frango cozido'],
 'Macarrão, molho bolognesa':['macarrao com carne moida','espaguete a bolonhesa','macarrão à bolonhesa'],
 'Pão, trigo, francês':['pao frances','paozinho','pao de padaria'],
 'Ovo, de galinha, inteiro, cozido/10minutos':['ovo cozido','ovo inteiro cozido'],
 'Ovo, de galinha, inteiro, frito':['ovo frito','ovo estrelado'],
 'Batata, inglesa, frita':['batata frita'], 'Pão, de queijo, assado':['pao de queijo'],
 'Cuscuz, de milho, cozido com sal':['cuscuz nordestino','cuscuz de milho'],
 'Estrogonofe de carne':['estrogonofe bovino'], 'Estrogonofe de frango':['estrogonofe de peito de frango'],
 'Queijo, mozarela':['mussarela'], 'Queijo, requeijão, cremoso':['requeijao'],
 'Mandioca, cozida':['aipim cozido','mandioca'], 'Macarrão, instantâneo':['miojo']
}
const tacoFoods=table.map(row=>({...row,v:nutrients(row.v),source:'TACO · NEPA/Unicamp',sourceUrl:taco}))
for(const f of tacoFoods)index(f,variants[f.name])

// USDA FoodData Central, SR Legacy 2018. Full row per product, never spliced onto a Brazilian cultivar.
// Files: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
// FDC IDs 1008,1003,1005,1004,1079,1087,1089,1093,1051,2000,1235,-,1258,1257,1092,1090,1162.
// For pure sugar used to sweeten a recipe, count the sugar added. For unsweetened juice/honey, free sugars
// include naturally occurring sugars. Whole raw fruit, vegetables and plain milk have no added/free sugar.
// https://www.who.int/news-room/fact-sheets/detail/healthy-diet
const usAliases:Record<number,string[]>={
 169655:['açúcar','açúcar branco','açúcar refinado','açúcar cristal'],168833:['açúcar mascavo'],
 172217:['leite','leite integral','leite de vaca'],171269:['leite desnatado'],171267:['leite semidesnatado'],
 171688:['maçã'],169098:['suco de laranja','suco de laranja natural'],169640:['mel'],
 174852:['refrigerante de cola','refri de cola','coca cola','coca cola normal','pepsi'],171890:['café','café preto','café sem açúcar'],
 169737:['macarrão cozido','espaguete cozido'],172470:['pasta de amendoim'],171284:['iogurte natural']
}
const usFoods=legacy.map(f=>({name:f.name,v:f.v,source:'USDA · SR Legacy '+f.id,sourceUrl:'https://fdc.nal.usda.gov/food-details/'+f.id+'/nutrients'}))
legacy.forEach((row,i)=>index(usFoods[i],usAliases[row.id]))

// TBCA/USP, selected reported facts only. Unknown nutrients remain null.
function tbca(code:string,name:string,v:Food['v'],aliases:string[]){
 index({name,v:nutrients(v),source:'TBCA · USP '+code,sourceUrl:'https://tbca.net.br/base-dados/composicao_alimentos.php?cod='+code},aliases)
}
const chicken=['filé de frango à parmegiana','peito de frango à parmegiana','frango empanado com queijo e molho','frango à parmegiana','parmegiana de frango com queijo','parmegiana']
const gnocchi=['nhoque à bolonhesa','nhoque com molho à bolonhesa','nhoque de batata com carne moída','nhoque com molho de carne moída','nhoque bolonhesa com carne moída']
tbca('BRC0494F','Parmegiana de frango',[292,20.6,12.5,12.9,1.19,null,null,null,51.8],chicken)
tbca('BRC1026B','Nhoque com carne moída',[162,6.38,27.3,3.43,1.83,null,null,null,61.6],gnocchi)
tbca('BRC1027B','Nhoque com carne moída sem sal',[162,6.4,27.3,3.45,1.83,11,1.42,124,61.8,null,0,null,0.9,0.02,207,17.5,4.61],gnocchi.map(x=>x+' sem sal'))

// Original reference mixtures by final plated weight. Neither cooking loss nor extra seasoning is inferred.
const products=new Map([...usFoods,...tacoFoods].map(r=>[r.name,r]))
function recipe(name:string,formula:[string,number][],other:string[]=[]){
 const parts=formula.map(([ingredient,grams])=>({food:products.get(ingredient),grams}))
 if(parts.some(p=>!p.food)||parts.reduce((s,p)=>s+p.grams,0)!==100)return
 const v=Array.from({length:17},(_,i)=>parts.some(p=>p.food!.v[i]==null)?null:
  Number((parts.reduce((s,p)=>s+p.grams*p.food!.v[i]!,0)/100).toFixed(3)))
 const us=parts.filter(p=>p.food!.source.startsWith('USDA'))
 const mixed=us.length>0&&us.length<parts.length
 index({name,v,estimated:true,source:us.length?'Receita estimada · '+(mixed?'TACO + ':'')+'USDA '+us.map(p=>p.food!.source.split(' ').pop()).join(', '):'Receita estimada · TACO/Unicamp',
  sourceUrl:us.length&&!mixed?'https://fdc.nal.usda.gov/download-datasets/':taco,ingredients:formula.map(([name,grams])=>({name,grams}))},other)
}
recipe("Parmegiana de frango com molho e muçarela",[["Frango, filé, à milanesa",65],["Tomate, molho industrializado",20],["Queijo, mozarela",15]],chicken)
recipe("Nhoque com carne moída e molho de tomate",[["Nhoque, batata, cozido",60],["Carne, bovina, acém, moído, cozido",22],["Tomate, molho industrializado",18]],gnocchi)
recipe("Bife à parmegiana",[["Carne, bovina, contra-filé, à milanesa",65],["Tomate, molho industrializado",20],["Queijo, mozarela",15]],["parmegiana de carne","parmegiana bovina","parmegiana de bife"])
recipe("Nhoque ao sugo",[["Nhoque, batata, cozido",76],["Tomate, molho industrializado",24]],["nhoque com molho de tomate"])
recipe("Nhoque de frango",[["Nhoque, batata, cozido",64],["Frango, peito, sem pele, cozido",22],["Tomate, molho industrializado",14]],["nhoque com frango desfiado"])
recipe("Arroz com feijão",[["Arroz, tipo 1, cozido",60],["Feijão, carioca, cozido",40]],["arroz e feijão carioca"])
recipe("Arroz integral com feijão",[["Arroz, integral, cozido",60],["Feijão, carioca, cozido",40]])
recipe("Arroz com feijão preto",[["Arroz, tipo 1, cozido",60],["Feijão, preto, cozido",40]])
recipe("Prato feito com frango grelhado",[["Arroz, tipo 1, cozido",35],["Feijão, carioca, cozido",25],["Frango, peito, sem pele, grelhado",30],["Tomate, salada",10]],["pf de frango","arroz feijão e frango","arroz com feijão e frango grelhado"])
recipe("Prato feito com bife",[["Arroz, tipo 1, cozido",34],["Feijão, carioca, cozido",25],["Carne, bovina, contra-filé, sem gordura, grelhado",30],["Tomate, salada",11]],["pf de carne","arroz feijão e bife","arroz feijão e carne"])
recipe("Prato feito com carne moída",[["Arroz, tipo 1, cozido",40],["Feijão, carioca, cozido",30],["Carne, bovina, acém, moído, cozido",30]],["arroz feijão e carne moída"])
recipe("Bife a cavalo",[["Carne, bovina, contra-filé, sem gordura, grelhado",70],["Ovo, de galinha, inteiro, frito",30]],["bife com ovo"])
recipe("Arroz com frango desfiado",[["Arroz, tipo 1, cozido",60],["Frango, peito, sem pele, cozido",40]],["arroz com frango"])
recipe("Galinhada",[["Arroz, tipo 1, cozido",55],["Frango, peito, sem pele, cozido",35],["Cenoura, cozida",5],["Milho, verde, enlatado, drenado",5]],["arroz de galinha"])
recipe("Frango com batata doce",[["Frango, peito, sem pele, grelhado",55],["Batata, doce, cozida",45]],["batata doce com frango grelhado"])
recipe("Escondidinho de carne moída",[["Mandioca, cozida",50],["Carne, bovina, acém, moído, cozido",35],["Queijo, requeijão, cremoso",8],["Queijo, mozarela",7]],["escondidinho de mandioca com carne moída"])
recipe("Escondidinho de carne seca",[["Mandioca, cozida",55],["Carne, bovina, seca, cozida",32],["Queijo, requeijão, cremoso",7],["Queijo, mozarela",6]])
recipe("Escondidinho de frango",[["Mandioca, cozida",55],["Frango, peito, sem pele, cozido",32],["Queijo, requeijão, cremoso",7],["Queijo, mozarela",6]])
recipe("Fricassê de frango",[["Frango, peito, sem pele, cozido",49],["Milho, verde, enlatado, drenado",22],["Queijo, requeijão, cremoso",13],["Creme de Leite",10],["Queijo, mozarela",6]],["fricasse"])
recipe("Lasanha à bolonhesa",[["Lasanha, massa fresca, cozida",40],["Carne, bovina, acém, moído, cozido",25],["Tomate, molho industrializado",20],["Queijo, mozarela",15]],["lasanha de carne","lasanha com carne moída"])
recipe("Lasanha de frango",[["Lasanha, massa fresca, cozida",40],["Frango, peito, sem pele, cozido",25],["Tomate, molho industrializado",20],["Queijo, mozarela",15]])
recipe("Lasanha de presunto e queijo",[["Lasanha, massa fresca, cozida",40],["Presunto, sem capa de gordura",22],["Tomate, molho industrializado",18],["Queijo, mozarela",20]])
recipe("Farofa de ovo",[["Farinha, de mandioca, torrada",53],["Ovo, de galinha, inteiro, frito",40],["Manteiga, com sal",7]])
recipe("Farofa de bacon",[["Farinha, de mandioca, torrada",68],["Toucinho, frito",22],["Manteiga, com sal",10]])
recipe("Cuscuz com ovo",[["Cuscuz, de milho, cozido com sal",65],["Ovo, de galinha, inteiro, frito",35]])
recipe("Cuscuz com frango",[["Cuscuz, de milho, cozido com sal",60],["Frango, peito, sem pele, cozido",40]])
recipe("Omelete com frango e queijo",[["Omelete, de queijo",70],["Frango, peito, sem pele, cozido",30]])
recipe("Pão com ovo",[["Pão, trigo, francês",50],["Ovo, de galinha, inteiro, frito",50]],["pão francês com ovo"])
recipe("Pão com manteiga",[["Pão, trigo, francês",90],["Manteiga, com sal",10]],["pão na chapa","pão francês com manteiga"])
recipe("Pão de queijo com requeijão",[["Pão, de queijo, assado",85],["Queijo, requeijão, cremoso",15]])
recipe("Misto quente",[["Pão, trigo, forma, integral",50],["Presunto, sem capa de gordura",22],["Queijo, mozarela",28]],["sanduíche de presunto e queijo"])
recipe("Sanduíche natural de frango",[["Pão, trigo, forma, integral",40],["Frango, peito, sem pele, cozido",35],["Queijo, requeijão, cremoso",12],["Cenoura, crua",8],["Alface, americana, crua",5]],["lanche natural de frango","sanduíche de frango"])
recipe("Sanduíche natural de atum",[["Pão, trigo, forma, integral",44],["Atum, conserva em óleo",33],["Queijo, requeijão, cremoso",12],["Tomate, salada",6],["Alface, americana, crua",5]],["lanche de atum"])
recipe("Salada verde com tomate",[["Alface, americana, crua",43],["Tomate, salada",33],["Pepino, cru",20],["Azeite, de oliva, extra virgem",4]],["salada de alface e tomate"])
recipe("Salada de frutas",[["Banana, prata, crua",30],["Manga, Haden, crua",30],["Laranja, pêra, crua",40]])
recipe("Café com leite",[["Café, infusão 10%",50],["Leite integral de vaca",50]],["café com leite sem açúcar","pingado"])
recipe("Café com açúcar",[["Café coado sem açúcar",95],["Açúcar cristal para adoçar",5]],["café adoçado","café preto com açúcar"])
recipe("Vitamina de banana",[["Banana, prata, crua",40],["Leite integral de vaca",60]],["banana com leite"])
recipe("Banana com aveia",[["Banana, prata, crua",80],["Aveia, flocos, crua",20]])
recipe("Mingau de aveia",[["Leite integral de vaca",85],["Aveia, flocos, crua",15]],["aveia com leite"])
recipe("Brigadeiro",[["Leite, condensado",72],["Chocolate, ao leite",22],["Manteiga, com sal",6]],["negrinho"])

// Limited Damerau distance for spelling errors and transposed characters.
// Prefix matching is allowed from two characters to avoid noisy short matches.
function cost(word:string,candidate:string){
 if(word===candidate)return 0
 if(word.length>=2&&candidate.startsWith(word))return 1
 if(word.length<4||candidate.length<4||/^\d/.test(word))return Infinity
 const limit=word.length>=8?2:1
 if(Math.abs(word.length-candidate.length)>limit)return Infinity
 let row=Array.from({length:candidate.length+1},(_,i)=>i)
 let prior=row
 for(let i=1;i<=word.length;i++){
  const next=[i]
  for(let j=1;j<=candidate.length;j++){
   next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+Number(word[i-1]!==candidate[j-1]))
   if(i>1&&j>1&&word[i-1]===candidate[j-2]&&word[i-2]===candidate[j-1])
    next[j]=Math.min(next[j],prior[j-2]+1)
  }
  if(Math.min(...next)>limit)return Infinity
  prior=row
  row=next
 }
 return row[candidate.length]<=limit?2+row[candidate.length]:Infinity
}
export function dishes(query:string):Food[]{
 const words=terms(query.slice(0,150))
 if(!words.length||words.length>14||words.every(w=>w.length<2))return []
 const without=query.toLowerCase().match(/\bsem\s+([^\s,]+)/)?.[1]
 const withTarget=query.toLowerCase().match(/\bcom\s+([^\s,]+)/)?.[1]
 const costs=words.map(()=>new Map<string,number>())
 const hits:{score:number,food:Food}[]=[]
 for(const {food,terms:forms} of catalog){
  const excluded=food.name.toLowerCase().match(/\bsem\s+([^\s,]+)/)?.[1]
  if(without&&!forms.some(f=>f[f.indexOf('sem')+1]===terms(without)[0]&&f.includes('sem')))continue
  if(withTarget&&excluded&&terms(excluded)[0]===terms(withTarget)[0])continue
  let best=Infinity
  for(const form of forms){
   if(withTarget&&form.includes('sem')&&form[form.indexOf('sem')+1]===terms(withTarget)[0])continue
   if(words.length>form.length||(words.includes('sem')&&!form.includes('sem')))continue
   let score=form.length-words.length
   const used=new Set<number>()
   for(let i=0;i<words.length;i++){
    let price=Infinity,found=-1
    for(let j=0;j<form.length;j++){
     if(used.has(j))continue
     const part=form[j]
     let value=costs[i].get(part)
     if(value===undefined){value=cost(words[i],part);costs[i].set(part,value)}
     if(value<price){price=value;found=j}
     if(!price)break
    }
    if(found<0){score=Infinity;break}
    used.add(found)
    score+=price*10
   }
   best=Math.min(best,score)
  }
  if(Number.isFinite(best)){
   const detail=food.v[9]!=null?0.25:0
   const direct=forms[0][0]===words[0]?0.2:0
   hits.push({food,score:best+(food.estimated?0.5:0)+(food.v[0]==null?12:0)-detail-direct})
  }
 }
 return hits.sort((a,b)=>a.score-b.score).map(r=>r.food)
}
