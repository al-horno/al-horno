// Shared by the browser and the order API. All amounts are whole Colombian pesos.
(() => {
 const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
 const text=(value,max)=>{if(typeof value!=='string'||!value.trim()||value.length>max)fail('Revisa el nombre y la descripción del producto.');return value.trim()};
 const amount=(n,nullable=false)=>{if(nullable&&n===null)return null;if(!Number.isSafeInteger(n)||n<0||n>1000000)fail('Usa precios enteros entre 0 y 1.000.000 pesos.');return n};
 function options(list,max){
  if(!Array.isArray(list)||list.length>max)fail('Hay demasiadas opciones.');
  const names=new Set();return list.map(o=>{if(!o||typeof o!=='object')fail('Opción inválida.');const name=text(o.name,50);const key=name.toLocaleLowerCase();if(names.has(key))fail('Los nombres de las opciones no se pueden repetir.');names.add(key);return {name,price:amount(o.price,true),active:o.active!==false}});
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
  return {stock,displayOrder,featured:p.featured===true,toppingMin,toppingMax,hidden:p.hidden===true,salePrice,isNew:p.isNew===true,ingredients,allergens,name:text(p.name,100),cat:text(p.cat,60),desc:text(p.desc,600),img,price,available:p.available,sizes,toppings};
 }
 function defaults(p){return {...p,available:p.available!==false,sizes:p.sizes??[{name:'Original',price:0}],toppings:p.toppings??[]};}
 function quote(product,item){
  if(!product||product.deletedAt||product.hidden)fail('Este postre ya no está en el menú. Retíralo del carrito.',409);
  const p=defaults(product);if(!p.available)fail(p.name+' está agotado. Retíralo del carrito.',409);
  if(!item||!Number.isInteger(item.qty)||item.qty<1||item.qty>99)fail('Cantidad inválida.');
  if(p.stock!=null&&item.qty>p.stock)fail('No hay suficientes unidades de '+p.name+'. Actualiza la cantidad.',409);
  const size=item.size==='Grande (por cotizar)'?'Grande':item.size;
  const choice=p.sizes.find(s=>s.name===size&&s.active!==false);
  if(!choice||!Array.isArray(item.toppings)||item.toppings.length>12||new Set(item.toppings).size!==item.toppings.length)fail('Las opciones cambiaron. Elige de nuevo este postre.',409);
  if(item.toppings.length<(p.toppingMin??0)||item.toppings.length>(p.toppingMax??12))fail('Selecciona entre '+(p.toppingMin??0)+' y '+(p.toppingMax??12)+' toppings.',409);
  const extras=[choice,...item.toppings.map(name=>{const t=p.toppings.find(t=>t.name===name&&t.active!==false);if(!t)fail('Un adicional ya no está disponible. Elige de nuevo este postre.',409);return t})];
  const price=(p.salePrice??p.price)+extras.reduce((sum,o)=>sum+(o.price??0),0);
  return {price,basePrice:p.salePrice??p.price,size,toppings:[...item.toppings],extras:extras.map(o=>({...o})),extrasPending:extras.some(o=>o.price===null),lineTotal:price*item.qty};
 }
 globalThis.AlHornoPricing={defaults,validateProduct,quote};
})();
