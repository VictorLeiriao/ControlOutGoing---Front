// Phrases are translated before individual ingredients to preserve the preparation.
const terms:Record<string,string>={
 'parmegiana de frango':'chicken parmesan','frango a parmegiana':'chicken parmesan',
 'frango parmegiana':'chicken parmesan','frango a parmigiana':'chicken parmesan',
 'file de frango a parmegiana':'chicken parmesan','bife a parmegiana':'beef parmesan',
 'nhoque com carne moida':'gnocchi with meat sauce','nhoque a bolonhesa':'gnocchi with meat sauce',
 'nhoque de batata':'potato gnocchi','molho de tomate':'tomato sauce','carne moida':'ground beef',
 'peito de frango':'chicken breast','carne bovina':'beef','carne de porco':'pork',
 'batata doce':'sweet potato','batata frita':'french fries','pure de batata':'mashed potatoes',
 'arroz integral':'brown rice','arroz branco':'white rice','feijao preto':'black beans',
 'leite integral':'whole milk','leite desnatado':'skim milk','leite condensado':'condensed milk',
 'iogurte natural':'plain yogurt','iogurte grego':'greek yogurt','queijo mussarela':'mozzarella',
 'queijo parmesao':'parmesan','pao integral':'whole wheat bread','pao frances':'french bread',
 'azeite de oliva':'olive oil','oleo de soja':'soybean oil','pasta de amendoim':'peanut butter',
 'aveia em flocos':'rolled oats','suco de laranja':'orange juice','agua de coco':'coconut water',
 'acucar mascavo':'brown sugar','chocolate ao leite':'milk chocolate','sem acucar':'unsweetened',
 'ovo mexido':'scrambled egg','ovos mexidos':'scrambled eggs','peixe grelhado':'grilled fish',
 'carne de panela':'beef stew','frango desfiado':'shredded chicken','file de frango':'chicken breast',
 arroz:'rice',feijao:'beans',ovo:'egg',ovos:'eggs',frango:'chicken',presunto:'ham',linguica:'sausage',
 carne:'meat',peru:'turkey',salmao:'salmon',peixe:'fish',atum:'tuna',sardinha:'sardines',camarao:'shrimp',
 nhoque:'gnocchi',macarrao:'pasta',espaguete:'spaghetti',lasanha:'lasagna',pizza:'pizza',
 acucar:'sugar',mel:'honey',bolo:'cake',cafe:'coffee',leite:'milk',iogurte:'yogurt',queijo:'cheese',
 manteiga:'butter',pao:'bread',aveia:'oats',farinha:'flour',mandioca:'cassava',batata:'potato',
 maca:'apple',pera:'pear',morango:'strawberry',melao:'melon',mamao:'papaya',laranja:'orange',
 abacaxi:'pineapple',melancia:'watermelon',abacate:'avocado',manga:'mango',uva:'grapes',
 alface:'lettuce',tomate:'tomato',cenoura:'carrot',cebola:'onion',alho:'garlic',brocolis:'broccoli',
 espinafre:'spinach',couve:'kale',abobora:'pumpkin',milho:'corn',azeite:'olive oil',sal:'salt',
 cozido:'cooked',cozida:'cooked',assado:'roasted',assada:'roasted',grelhado:'grilled',grelhada:'grilled',
 frito:'fried',frita:'fried',cru:'raw',crua:'raw',empanado:'breaded',empanada:'breaded'
}
export function usdaTerm(query:string){
 const words=query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim().split(/\s+/)
 const result:string[]=[]
 for(let i=0;i<words.length;){
  let n=Math.min(words.length-i,5)
  while(n>0&&!Object.prototype.hasOwnProperty.call(terms,words.slice(i,i+n).join(' ')))n--
  if(n){result.push(terms[words.slice(i,i+n).join(' ')]);i+=n}
  else{const word=words[i++];if(!['de','da','do','a','com','e','em'].includes(word))result.push(word)}
 }
 return result.join(' ')||query.trim()
}
