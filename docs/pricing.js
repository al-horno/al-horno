// Shared by the browser and the order API. All amounts are whole Colombian pesos.
(() => {
 const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
 const text=(value,max)=>{if(typeof value!=='string'||!value.trim()||value.length>max)fail('Revisa el nombre y la descripción del producto.');return value.trim()};
 const amount=(n,nullable=false)=>{if(nullable&&n===null)return null;if(!Number.isSafeInteger(n)||n<0||n>1000000)fail('Usa precios enteros entre 0 y 1.000.000 pesos.');return n};
 const groupLabels={base:'Base',flavor:'Sabor',filling:'Relleno',cover:'Cobertura',sauce:'Salsa',packaging:'Empaque'};
 function customization(value=[]){
  if(!Array.isArray(value)||value.length>6)fail('Revisa las opciones de personalización.');
  const seen=new Set();return value.map(g=>{if(!g||!Object.hasOwn(groupLabels,g.key)||seen.has(g.key))fail('Grupo de personalización inválido o repetido.');seen.add(g.key);const list=options(g.options,12);if(!list.length||g.required===true&&!list.some(o=>o.active))fail('Agrega opciones activas para '+groupLabels[g.key]+'.');return {key:g.key,required:g.required===true,options:list};});
 }
 function choiceLabels(choices={}){if(!choices||typeof choices!=='object'||Array.isArray(choices))return [];return Object.entries(choices).filter(([key])=>Object.hasOwn(groupLabels,key)).map(([key,name])=>groupLabels[key]+': '+name);}
 function giftBox(value,sizes){
  if(value==null||value.enabled!==true)return null;
  if(!Array.isArray(value.allowedIds)||!value.allowedIds.length||value.allowedIds.length>100||value.allowedIds.some(id=>typeof id!=='string'||!/^[a-z0-9_-]{1,40}$/.test(id))||new Set(value.allowedIds).size!==value.allowedIds.length)fail('Selecciona los postres que podrá contener la caja.');
  if(!Array.isArray(value.capacities)||value.capacities.length!==sizes.length)fail('Configura la capacidad de cada tamaño de caja.');
  const capacities=sizes.map(s=>{const matches=value.capacities.filter(c=>c.size===s.name);if(matches.length!==1||!Number.isInteger(matches[0].capacity)||matches[0].capacity<1||matches[0].capacity>24)fail('Cada tamaño de caja necesita entre 1 y 24 postres.');return {size:s.name,capacity:matches[0].capacity};});
  return {enabled:true,allowedIds:[...value.allowedIds],capacities};
 }
 function options(list,max){
  if(!Array.isArray(list)||list.length>max)fail('Hay demasiadas opciones.');
  const names=new Set();return list.map(o=>{if(!o||typeof o!=='object')fail('Opción inválida.');const name=text(o.name,50);const key=name.toLocaleLowerCase();if(names.has(key))fail('Los nombres de las opciones no se pueden repetir.');names.add(key);const image=typeof o.image==='string'?o.image:'';if(image&&(!image.startsWith('https://')||image.length>1000))fail('La imagen de la opción necesita una dirección HTTPS.');return {name,price:amount(o.price,true),active:o.active!==false,...(image?{image}:{})}});
 }
 function validateProduct(p){
  if(!p||typeof p!=='object')fail('Producto inválido.');
  const sizes=options(p.sizes,8),toppings=options(p.toppings,12);
  if(!sizes.length||sizes[0].name!=='Original'||sizes[0].price!==0)fail('El tamaño Original debe estar incluido, sin recargo.');
  if(typeof p.available!=='boolean')fail('Indica si el producto está disponible.');
  const img=text(p.img,1000);
  if(img!=='./assets/al-horno-logo.png'){let u;try{u=new URL(img)}catch{fail('La foto necesita una dirección HTTPS válida.')}if(u.protocol!=='https:'||u.username||u.password)fail('La foto necesita una dirección HTTPS válida.');}
  const price=amount(p.price);if(price<1)fail('El precio del postre debe ser mayor que cero.');
  const salePrice=p.salePrice==null?null:amount(p.salePrice);if(salePrice!==null&&(salePrice<1||salePrice>=price))fail('La oferta debe ser menor que el precio base y mayor que cero.');
  const ingredients=typeof p.ingredients==='string'?p.ingredients.trim():'',allergens=typeof p.allergens==='string'?p.allergens.trim():'';if(ingredients.length>600||allergens.length>300)fail('Acorta los ingredientes o alérgenos.');
  const toppingMin=p.toppingMin??0,toppingMax=p.toppingMax??12;if(!Number.isInteger(toppingMin)||!Number.isInteger(toppingMax)||toppingMin<0||toppingMax>12||toppingMin>toppingMax||toppingMin>toppings.filter(t=>t.active).length)fail('Revisa el mínimo y máximo de toppings.');
  const stock=p.stock==null?null:p.stock;if(stock!==null&&(!Number.isSafeInteger(stock)||stock<0||stock>1000000))fail('Las existencias deben ser un entero entre 0 y 1.000.000.');const displayOrder=p.displayOrder??1000;if(!Number.isInteger(displayOrder)||displayOrder<0||displayOrder>10000)fail('El orden debe estar entre 0 y 10000.');
  return {giftBox:giftBox(p.giftBox,sizes),customization:customization(p.customization),stock,displayOrder,featured:p.featured===true,toppingMin,toppingMax,hidden:p.hidden===true,salePrice,isNew:p.isNew===true,ingredients,allergens,name:text(p.name,100),cat:text(p.cat,60),desc:text(p.desc,600),img,price,available:p.available,sizes,toppings};
 }
 function defaults(p){return {...p,available:p.available!==false,sizes:p.sizes??[{name:'Original',price:0}],toppings:p.toppings??[]};}
 function quote(product,item,catalog=[]){
  if(!product||product.deletedAt||product.hidden)fail('Este postre ya no está en el menú. Retíralo del carrito.',409);
  const p=defaults(product);if(!p.available)fail(p.name+' está agotado. Retíralo del carrito.',409);
  if(!item||!Number.isInteger(item.qty)||item.qty<1||item.qty>99)fail('Cantidad inválida.');
  if(p.stock!=null&&item.qty>p.stock)fail('No hay suficientes unidades de '+p.name+'. Actualiza la cantidad.',409);
  const size=item.size==='Grande (por cotizar)'?'Grande':item.size;
  const choice=p.sizes.find(s=>s.name===size&&s.active!==false);
  if(!choice||!Array.isArray(item.toppings)||item.toppings.length>12||new Set(item.toppings).size!==item.toppings.length)fail('Las opciones cambiaron. Elige de nuevo este postre.',409);
  if(item.toppings.length<(p.toppingMin??0)||item.toppings.length>(p.toppingMax??12))fail('Selecciona entre '+(p.toppingMin??0)+' y '+(p.toppingMax??12)+' toppings.',409);
  const extras=[choice,...item.toppings.map(name=>{const t=p.toppings.find(t=>t.name===name&&t.active!==false);if(!t)fail('Un adicional ya no está disponible. Elige de nuevo este postre.',409);return t})];
  const groups=p.customization||[],submitted=item.choices??{},choices={};
  if(!submitted||typeof submitted!=='object'||Array.isArray(submitted)||Object.keys(submitted).some(key=>!groups.some(g=>g.key===key)))fail('La personalización cambió. Elige nuevamente las opciones.',409);
  for(const group of groups){const name=submitted[group.key];if(name===undefined||name===''){if(group.required)fail('Selecciona '+groupLabels[group.key].toLowerCase()+' para continuar.',409);continue;}const option=group.options.find(o=>o.name===name&&o.active!==false);if(!option)fail('La opción de '+groupLabels[group.key].toLowerCase()+' ya no está disponible.',409);choices[group.key]=option.name;extras.push({...option,group:group.key});}
  let boxContents=[],contentTotal=0,giftMessage='';
  if(p.giftBox?.enabled){
   const contents=item.boxContents,capacity=p.giftBox.capacities.find(c=>c.size===size)?.capacity;
   if(!Array.isArray(contents)||!contents.length||contents.length>24||new Set(contents.map(x=>x?.id)).size!==contents.length)fail('Elige los postres de tu caja.',409);
   let count=0;boxContents=contents.map(x=>{if(!x||!p.giftBox.allowedIds.includes(x.id)||x.id===p.id||!Number.isInteger(x.qty)||x.qty<1||x.qty>24)fail('Revisa el contenido de la caja.',409);const child=catalog.find(c=>c.id===x.id);if(!child||child.giftBox?.enabled)fail('Un postre de la caja ya no está disponible.',409);const q=quote(child,{qty:1,size:'Original',toppings:[]});if(child.stock!=null&&x.qty*item.qty>child.stock)fail('No hay suficientes unidades de '+child.name+' para las cajas.',409);count+=x.qty;contentTotal+=q.price*x.qty;return {id:child.id,name:child.name,qty:x.qty,price:q.price,version:child.version};});
   if(count!==capacity)fail('Completa tu caja con '+capacity+' postres. Llevas '+count+'.',409);
   if(item.giftMessage!==undefined&&(typeof item.giftMessage!=='string'||item.giftMessage.length>300))fail('La dedicatoria admite hasta 300 caracteres.');giftMessage=(item.giftMessage||'').trim();
  }else if(item.boxContents?.length)fail('Este postre no permite armar una caja.',409);
  const price=(p.salePrice??p.price)+extras.reduce((sum,o)=>sum+(o.price??0),0)+contentTotal;
  return {boxContents,giftMessage,contentTotal,choices,price,basePrice:p.salePrice??p.price,size,toppings:[...item.toppings],extras:extras.map(o=>({...o})),extrasPending:extras.some(o=>o.price===null),lineTotal:price*item.qty};
 }
 function stockQuantities(items){const quantities=new Map();for(const item of items){quantities.set(item.id,(quantities.get(item.id)||0)+item.qty);for(const part of Array.isArray(item.boxContents)?item.boxContents:[])if(part&&typeof part.id==='string'&&Number.isInteger(part.qty))quantities.set(part.id,(quantities.get(part.id)||0)+part.qty*item.qty);}return quantities;}
 globalThis.AlHornoPricing={stockQuantities,giftBox,groupLabels,customization,choiceLabels,defaults,validateProduct,quote};
})();
