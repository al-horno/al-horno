import './shop-rules.js';
import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
import './pricing.js';
import './categories.js';
const categoryRules=(globalThis as any).AlHornoCategories;
const pricing=(globalThis as any).AlHornoPricing;
import {decodePhoto,PHOTO_BUCKET,PHOTO_LIMIT} from './photo.ts';
const URL=Deno.env.get('SUPABASE_URL')!,KEY=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,ANON=Deno.env.get('SUPABASE_ANON_KEY')!;
const ORIGIN='https://al-horno.github.io',ADMIN='gamerpixelpulse@gmail.com';
const db=createClient(URL,KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const auth=()=>createClient(URL,ANON,{auth:{persistSession:false,autoRefreshToken:false}});
const allowedOrigins=new Set([ORIGIN,'https://al-horno-postres.jtatianaortiz.chatgpt.site']);
const baseHeaders={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
function bad(message:string,status=400):never{throw Object.assign(new Error(message),{status});}
function str(v:unknown,max=250,required=true){if(typeof v!=='string'||v.length>max||(required&&!v.trim()))bad('Revisa los campos del formulario');return v.trim();}
function uuid(v:unknown){const s=str(v,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))bad('Identificador inválido');return s;}
async function hash(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');}
async function rate(key:string,max:number,seconds:number){const {data,error}=await db.rpc('ah_rate_limit',{p_key:key,p_max:max,p_seconds:seconds});if(error)bad('Servicio temporalmente no disponible',503);if(!data)bad('Demasiados intentos. Espera un momento.',429);}
async function actor(req:Request){const token=req.headers.get('Authorization')?.replace(/^Bearer /,'')||'';if(token.startsWith('guest.')){const {data,error}=await db.from('ah_guests').select('owner_id,expires_at').eq('token_hash',await hash(token)).maybeSingle();if(error||!data||new Date(data.expires_at).getTime()<Date.now())bad('Tu sesión expiró. Vuelve a entrar.',401);return {id:data.owner_id,role:'guest',name:'Invitado'};}
 const {data:{user},error}=await auth().auth.getUser(token);if(error||!user)bad('Inicia sesión para continuar',401);const {data:p}=await db.from('ah_profiles').select('username').eq('user_id',user.id).maybeSingle();const {data:admin}=await db.from('ah_admins').select('user_id').eq('user_id',user.id).maybeSingle();return {id:user.id,name:p?.username||'Cliente',role:admin&&user.email_confirmed_at&&user.email?.toLowerCase()===ADMIN?'administrator':'user'};}
function mustAdmin(a:{role:string}){if(a.role!=='administrator')bad('No tienes permiso',403);}
function checked<T extends {error:unknown,data:unknown}>(r:T){if(r.error)bad('No se pudo guardar. Intenta nuevamente.',503);return r.data;}
async function catalogRows(){return checked(await db.from('ah_products').select('id,data,version').is('data->>deletedAt',null).order('sort_order').order('created_at').order('id').limit(500)) as any[];}
async function publicCatalog(admin=false){const settings=await shopSettings(),rules=settings.categories||[];const rows=(await catalogRows()).map(r=>{const cat=categoryRules.resolve(rules,r.data.cat);return {...r,data:{...r.data,cat:cat.name,available:r.data.available!==false&&(admin||r.data.stock!==0),hidden:r.data.hidden||(!admin&&cat.hidden)}}});rows.sort((a,b)=>{const rank=(r:any)=>{const i=rules.findIndex((c:any)=>!c.replacement&&c.name===r.data.cat);return i<0?rules.length:i};return rank(a)-rank(b)||(a.data.displayOrder??1000)-(b.data.displayOrder??1000)});const photos=checked(await db.from('ah_product_images').select('product_id,image_url').limit(500)) as any[];return rows.filter(r=>!r.data.deletedAt&&(admin||!r.data.hidden)).map(r=>({...r.data,id:r.id,version:r.version,baseImg:r.data.img,img:photos.find(p=>p.product_id===r.id)?.image_url||r.data.img}));}
const shopRules=(globalThis as any).AlHornoShopRules;
async function shopSettings(){const r=checked(await db.from('ah_shop_settings').select('data,version').eq('id',true).single()) as any;return {...r.data,opening:shopRules.validateOpening(r.data.opening),version:r.version};}
Deno.serve(async req=>{
 const origin=req.headers.get('Origin');
 const headers={...baseHeaders,'Access-Control-Allow-Origin':origin&&allowedOrigins.has(origin)?origin:ORIGIN};
 const result=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
 try{
 if(origin&&!allowedOrigins.has(origin))bad('Origen no permitido',403);
 if(req.method==='OPTIONS')return new Response(null,{headers});
 const path=new globalThis.URL(req.url).pathname.split('/al-horno-api')[1]||'/';
 const photoRoute=path.match(/^\/products\/([a-z0-9_-]{1,40})\/image$/);
 // Check administrator permissions before reading the larger image payload.
 const photoActor=photoRoute&&req.method==='POST'?await actor(req):null;
 if(photoActor)mustAdmin(photoActor);
 let b:any={};if(!['GET','HEAD'].includes(req.method)){if(!req.headers.get('Content-Type')?.startsWith('application/json'))bad('Formato inválido',415);const max=photoActor?Math.ceil(PHOTO_LIMIT/3)*4+200:40000;if(Number(req.headers.get('Content-Length'))>max)bad('Solicitud demasiado grande',413);const raw=await req.text();if(raw.length>max)bad('Solicitud demasiado grande',413);try{b=JSON.parse(raw)}catch{bad('Solicitud inválida')}if(!b||typeof b!=='object'||Array.isArray(b))bad('Solicitud inválida');}
 const ip=await hash(req.headers.get('x-forwarded-for')?.split(',')[0]||req.headers.get('cf-connecting-ip')||'unknown');
 if(path==='/guest'&&req.method==='POST'){await rate('guest:'+ip,20,3600);const token='guest.'+crypto.randomUUID()+crypto.randomUUID();const saved=await db.from('ah_guests').insert({token_hash:await hash(token)}).select('owner_id').single();checked(saved);return result({token,user:{id:saved.data!.owner_id,role:'guest',name:'Invitado'}});}
 if(path==='/register'&&req.method==='POST'){await rate('register:'+ip,8,3600);const username=str(b.name,40).toLowerCase(),email=str(b.email,200).toLowerCase(),password=str(b.password,128);if(!/^[a-z0-9_.-]{3,40}$/.test(username)||password.length<8||!email.includes('@'))bad('Usa un nombre de 3–40 caracteres sin espacios y una contraseña de al menos 8 caracteres.');const {error}=await auth().auth.signUp({email,password,options:{data:{username},emailRedirectTo:ORIGIN+'/al-horno/'}});if(error)bad('No se pudo crear la cuenta. Revisa el nombre, correo y contraseña o intenta más tarde.');return result({message:'Revisa tu correo para confirmar la cuenta. Después inicia sesión con tu nombre y contraseña.'});}
 if(path==='/forgot-password'&&req.method==='POST'){
  const email=str(b.email,200).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))bad('Escribe un correo válido.');
  await rate('recovery-ip:'+ip,5,3600);
  await rate('recovery-email:'+await hash(email),3,3600);
  const {error}=await auth().auth.resetPasswordForEmail(email,{redirectTo:ORIGIN+'/al-horno/'});
  if(error)bad('No pudimos enviar el enlace. Espera unos minutos e intenta nuevamente.',503);
  return result({message:'Si ese correo tiene una cuenta, recibirás un enlace para cambiar la contraseña. Revisa también Spam.'});
 }
 if(path==='/reset-password'&&req.method==='POST'){
  const token=req.headers.get('Authorization')?.replace(/^Bearer /,'')||'';
  const client=auth();
  const verified=await client.auth.getUser(token);
  if(verified.error||!verified.data.user)bad('El enlace venció o no es válido. Solicita uno nuevo.',401);
  await rate('reset-password:'+verified.data.user.id,5,3600);
  if(typeof b.password!=='string'||b.password.length<8||b.password.length>128||b.password.trim()!==b.password)bad('Usa entre 8 y 128 caracteres, sin espacios al principio ni al final.');
  const restored=await client.auth.setSession({access_token:token,refresh_token:str(b.refreshToken,2000)});
  if(restored.error||restored.data.user?.id!==verified.data.user.id)bad('El enlace venció. Solicita uno nuevo.',401);
  const changed=await client.auth.updateUser({password:b.password});
  if(changed.error)bad('No se pudo cambiar la contraseña. Usa una nueva y más segura, o solicita otro enlace.',400);
  await client.auth.signOut({scope:'global'});
  return result({message:'Contraseña actualizada. Inicia sesión con tu nombre de usuario y la nueva contraseña.'});
 }
 if(path==='/login'&&req.method==='POST'){await rate('login:'+ip,15,900);const name=str(b.name,200).toLowerCase(),password=str(b.password,128);await rate('login-name:'+await hash(name),15,900);const {data:p}=await db.from('ah_profiles').select('email').eq('username',name).maybeSingle();const {data,error}=await auth().auth.signInWithPassword({email:p?.email||'not-found@invalid.example',password});if(error||!data.session)bad('Nombre o contraseña incorrectos, o correo sin confirmar.',401);return result({session:data.session});}
 if(path==='/refresh'&&req.method==='POST'){await rate('refresh:'+ip,100,3600);const {data,error}=await auth().auth.refreshSession({refresh_token:str(b.refreshToken,500)});if(error||!data.session)bad('Inicia sesión nuevamente',401);return result({session:data.session});}
 if(path==='/catalog'&&req.method==='GET')return result({products:await publicCatalog(),settings:await shopSettings(),bestsellers:checked(await db.rpc('ah_bestsellers'))});
 if(path==='/reviews'&&req.method==='GET'){const id=new globalThis.URL(req.url).searchParams.get('product');if(!id||!/^[a-z0-9_-]{1,40}$/.test(id))bad('Postre inválido');return result({reviews:checked(await db.from('ah_reviews').select('id,alias,rating,body,created_at').eq('product_id',id).order('created_at',{ascending:false}).limit(100))});}
 if(path==='/product-images'&&req.method==='GET')return result({images:checked(await db.from('ah_product_images').select('product_id,image_url,updated_at').limit(100))});
 const a=photoActor||await actor(req);if(path==='/me'&&req.method==='GET')return result({user:a});
 if(path==='/categories'&&req.method==='GET'){mustAdmin(a);const s=await shopSettings();return result({categories:categoryRules.collect(s.categories||[],(await catalogRows()).filter(r=>!r.data.deletedAt).map(r=>r.data)),version:s.version});}
 if(path==='/categories'&&req.method==='PATCH'){
  mustAdmin(a);await rate('settings:'+a.id,30,3600);const previous=await shopSettings();if(b.version!==previous.version)bad('La configuración cambió. Recarga antes de guardar.',409);
  const categories=categoryRules.validate(b.categories),existing=categoryRules.collect(previous.categories||[],(await catalogRows()).filter(r=>!r.data.deletedAt).map(r=>r.data));
  if(existing.some((c:any)=>!categories.some((n:any)=>n.key===c.key)))bad('Para eliminar una categoría, selecciona dónde trasladar sus productos.');
  const {version,...data}=previous;const saved=checked(await db.from('ah_shop_settings').update({data:{...data,categories},version:version+1}).eq('id',true).eq('version',version).select('version').maybeSingle());if(!saved)bad('La configuración cambió. Recarga antes de guardar.',409);return result({categories,version:version+1});
 }
 if(path==='/business-stats'&&req.method==='GET'){mustAdmin(a);return result({stats:checked(await db.rpc('ah_business_stats'))});}
 if(path==='/settings'&&req.method==='PATCH'){mustAdmin(a);await rate('settings:'+a.id,30,3600);const previous=await shopSettings();const data={...shopRules.validate({...b,orderPolicy:b.orderPolicy===undefined?previous.orderPolicy:b.orderPolicy,presentation:b.presentation===undefined?previous.presentation:b.presentation,opening:b.opening===undefined?previous.opening:b.opening}),categories:previous.categories||[]};if(!Number.isInteger(b.version))bad('Actualiza la configuración.',409);const r=await db.from('ah_shop_settings').update({data,version:b.version+1}).eq('id',true).eq('version',b.version).select('data,version').maybeSingle();checked(r);if(!r.data)bad('La configuración cambió. Vuelve a cargarla.',409);return result({settings:{...r.data.data,version:r.data.version}});}
 if(path==='/reviews'&&req.method==='POST'){await rate('review:'+a.id,10,3600);const orderId=uuid(b.orderId),productId=str(b.productId,40);const order=checked(await db.from('ah_orders').select('payload,status').eq('id',orderId).eq('owner_id',a.id).maybeSingle()) as any;if(!order||order.status!=='entregado'||!order.payload.items.some((x:any)=>x.id===productId))bad('Solo puedes reseñar un postre de un pedido tuyo entregado.',403);if(!Number.isInteger(b.rating)||b.rating<1||b.rating>5)bad('Elige una calificación del 1 al 5.');const saved=await db.from('ah_reviews').insert({owner_id:a.id,order_id:orderId,product_id:productId,alias:str(b.alias,40),rating:b.rating,body:str(b.body,600)});if(saved.error?.code==='23505')bad('Ya compartiste una reseña de este postre.',409);checked(saved);return result({message:'Gracias. Tu reseña de compra verificada ya es pública.'},201);}
 const productRoute=path.match(/^\/products\/([a-z0-9_-]{1,40})$/);
 if(path==='/products'&&req.method==='GET'){mustAdmin(a);return result({products:await publicCatalog(true),settingsVersion:(await shopSettings()).version});}
 if(productRoute&&req.method==='DELETE'){
  mustAdmin(a);await rate('product:'+a.id,100,3600);
  if(!Number.isInteger(b.version)||b.version<1)bad('Actualiza el producto antes de eliminar.',409);
  const old=checked(await db.from('ah_products').select('id,data,version').eq('id',productRoute[1]).maybeSingle()) as any;
  if(!old)bad('Postre no encontrado',404);
  if(old.data.deletedAt)return result({deleted:true,id:old.id});
  if(old.version!==b.version)bad('Este producto cambió. Recarga antes de eliminar.',409);
  const saved=checked(await db.from('ah_products').update({data:{...old.data,deletedAt:new Date().toISOString(),deletedBy:a.id,hidden:true},version:old.version+1}).eq('id',old.id).eq('version',old.version).select('id').maybeSingle());
  if(!saved)bad('Este producto cambió. Recarga antes de eliminar.',409);
  return result({deleted:true,id:old.id});
 }
 if((path==='/products'&&req.method==='POST')||(productRoute&&req.method==='PATCH')){
  mustAdmin(a);await rate('product:'+a.id,100,3600);const old=productRoute?checked(await db.from('ah_products').select('data').eq('id',productRoute[1]).maybeSingle()) as any:null;if(productRoute&&(!old||old.data.deletedAt))bad('Este producto ya no está en el menú.',409);const data=pricing.validateProduct({...old?.data,...b});const settings=await shopSettings();if(b.settingsVersion!==undefined&&b.settingsVersion!==settings.version)bad('Las categorías o la configuración cambiaron. Descarta los cambios y vuelve a abrir el postre.',409);const category=categoryRules.resolve(settings.categories||[],data.cat);data.cat=category.key;
  if(productRoute){if(!Number.isInteger(b.version)||b.version<1)bad('Actualiza el producto antes de guardar.',409);const saved=await db.from('ah_products').update({data,version:b.version+1}).eq('id',productRoute[1]).eq('version',b.version).select('id,data,version').maybeSingle();checked(saved);if(!saved.data)bad('Este producto cambió en otro dispositivo. Vuelve a cargarlo antes de guardar.',409);return result({product:{...saved.data.data,id:saved.data.id,version:saved.data.version}});}
  const count=await db.from('ah_products').select('id',{count:'exact',head:true}).is('data->>deletedAt',null);if(count.error)bad('No se pudo consultar el catálogo.',503);if((count.count||0)>=500)bad('El catálogo admite hasta 500 postres.');
  const saved=checked(await db.from('ah_products').insert({id:'p_'+crypto.randomUUID().replaceAll('-',''),data}).select('id,data,version').single()) as any;
  return result({product:{...saved.data,id:saved.id,version:saved.version}},201);
 }
 if(photoRoute&&req.method==='POST'){
  mustAdmin(a);const id=photoRoute[1];const product=checked(await db.from('ah_products').select('id,data').eq('id',id).maybeSingle()) as any;if(!product||product.data.deletedAt)bad('Postre no encontrado',404);
  await rate('photo:'+a.id,60,3600);
  if(b.reset===true){checked(await db.from('ah_product_images').delete().eq('product_id',id));return result({product_id:id,image_url:null});}
  const photo=decodePhoto(b.image);
  const bucket=await db.storage.getBucket(PHOTO_BUCKET);
  if(bucket.error){const created=await db.storage.createBucket(PHOTO_BUCKET,{public:true,allowedMimeTypes:['image/jpeg','image/png','image/webp'],fileSizeLimit:PHOTO_LIMIT});if(created.error)checked(await db.storage.getBucket(PHOTO_BUCKET));}
  const file=id+'/'+crypto.randomUUID()+'.'+photo.extension;
  checked(await db.storage.from(PHOTO_BUCKET).upload(file,photo.bytes,{contentType:photo.mime,cacheControl:'31536000',upsert:false}));
  const image_url=db.storage.from(PHOTO_BUCKET).getPublicUrl(file).data.publicUrl;
  const saved=await db.from('ah_product_images').upsert({product_id:id,image_url,updated_at:new Date().toISOString()}).select('product_id,image_url,updated_at').single();
  return result(checked(saved));
 }
 if(path==='/orders'&&req.method==='GET'){
  const params=new globalThis.URL(req.url).searchParams,admin=a.role==='administrator';
  const page=Number(params.get('page')||1);if(!Number.isSafeInteger(page)||page<1||page>1000000)bad('Página inválida');
  const month=admin?(params.get('month')||shopRules.today().slice(0,7)):null,date=admin?(params.get('date')||null):null,state=admin?(params.get('state')||null):null,delivery=admin?(params.get('delivery')||null):null;
  if(month&&!/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(month))bad('Mes inválido');
  if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!date.startsWith(month!)||!Number.isFinite(Date.parse(date+'T12:00:00Z'))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date))bad('Fecha inválida');
  if(state&&!['recibido','confirmado','preparando','listo_recoger','en_camino','entregado','cancelado'].includes(state))bad('Estado inválido');
  if(delivery&&!['delivery','pickup'].includes(delivery))bad('Entrega inválida');
  return result(checked(await db.rpc('ah_orders_page',{p_owner:admin?null:a.id,p_month:month?month+'-01':null,p_date:date,p_state:state,p_delivery:delivery,p_page:page})));
 }
 if(path==='/orders'&&req.method==='POST'){
  const key=uuid(b.requestKey);const {data:existing}=await db.from('ah_orders').select('*').eq('owner_id',a.id).eq('request_key',key).maybeSingle();if(existing)return result({order:existing});await rate('order:'+a.id,15,3600);
  if(!Array.isArray(b.items)||!b.items.length||b.items.length>50)bad('Revisa el carrito');
  const rows=await catalogRows(),settings=await shopSettings();const orderCatalog=rows.map(r=>({...r.data,id:r.id,version:r.version,hidden:r.data.hidden||categoryRules.resolve(settings.categories||[],r.data.cat).hidden}));
  const items=b.items.map((x:any)=>{if(!x||typeof x!=='object')bad('Producto inválido');const r=rows.find(r=>r.id===x.id);const p=r?{...r.data,id:r.id}:null;if(p){const cat=categoryRules.resolve(settings.categories||[],p.cat);if(cat.hidden)bad('Esta categoría no está disponible.',409);}const q=pricing.quote(p,x,orderCatalog);if(x.expectedPrice!==q.price||(x.expectedVersion!==undefined&&x.expectedVersion!==r.version)||(x.expectedPending!==undefined&&x.expectedPending!==q.extrasPending))bad('El menú cambió. Revisa los precios actualizados y vuelve a enviar.',409);return {id:p.id,name:p.name,...q,qty:x.qty,note:str(x.note||'',300,false)};});
  for(const [id,qty] of pricing.stockQuantities(items)){const p=rows.find(r=>r.id===id);if(p?.data.stock!=null&&qty>p.data.stock)bad('No hay suficientes unidades de un postre. Revisa el carrito.',409);}
  const delivery=shopRules.delivery(settings,b);if((b.settingsVersion!==undefined&&b.settingsVersion!==settings.version)||(b.expectedDelivery!==undefined&&b.expectedDelivery!==delivery.delivery))bad('La entrega cambió. Revisa el total y vuelve a enviar.',409);
  if(!['Efectivo','Nequi','WhatsApp'].includes(b.payment))bad('Forma de pago inválida');const sub=items.reduce((n:number,x:any)=>n+x.price*x.qty,0);const payload={...shopRules.schedule(b,Date.now(),settings),items,name:str(b.name,100),phone:str(b.phone,30),address:delivery.fulfillment==='pickup'?delivery.pickupAddress:str(b.address,300),notes:str(b.notes||'',500,false),payment:b.payment,paymentStatus:'pendiente',subtotal:sub,...delivery,total:sub+delivery.delivery,extrasPending:items.some((x:any)=>x.extrasPending)};
  const created=await db.from('ah_orders').insert({owner_id:a.id,request_key:key,payload}).select('*').single();if(created.error?.code==='P0001'&&created.error.message.startsWith('Pedidos:'))bad(created.error.message,409);if(created.error?.code==='23505'){const duplicate=await db.from('ah_orders').select('*').eq('owner_id',a.id).eq('request_key',key).single();return result({order:checked(duplicate)});}return result({order:checked(created)},201);
 }
 if(path.startsWith('/orders/')&&req.method==='PATCH'){mustAdmin(a);const id=uuid(path.split('/')[2]);if(!['recibido','confirmado','preparando','listo_recoger','en_camino','entregado','cancelado'].includes(b.status)||!Number.isInteger(b.version))bad('Estado inválido');const current=checked(await db.from('ah_orders').select('*').eq('id',id).maybeSingle()) as any;if(!current)bad('Pedido no encontrado',404);if(current.version!==b.version)bad('El pedido cambió. Actualiza el panel.',409);const next=shopRules.nextStates(current);if(b.status!==current.status&&!next.includes(b.status))bad('Ese cambio de estado no corresponde al pedido.',409);const changed=await db.from('ah_orders').update({status:b.status,version:b.version+1}).eq('id',id).eq('version',b.version).select('*').maybeSingle();if(changed.error?.code==='P0001'&&changed.error.message.startsWith('Existencias'))bad(changed.error.message,409);checked(changed);if(!changed.data)bad('El pedido cambió. Actualiza el panel.',409);return result({order:changed.data});}
 if(path==='/threads'&&req.method==='GET'){let q=db.from('ah_threads').select('*').order('created_at',{ascending:false}).limit(200);if(a.role!=='administrator')q=q.eq('owner_id',a.id);return result({threads:checked(await q)});}
 if(path==='/threads'&&req.method==='POST'){await rate('thread:'+a.id,5,3600);const name=str(b.name,100),message=str(b.message,2000);const thread=await db.from('ah_threads').insert({owner_id:a.id,name}).select('*').single();checked(thread);const msg=await db.from('ah_messages').insert({thread_id:thread.data!.id,sender:'cliente',body:message});if(msg.error){await db.from('ah_threads').delete().eq('id',thread.data!.id);bad('No pudimos guardar tu mensaje. Intenta otra vez.',503)}return result({thread:thread.data},201);}
 const match=path.match(/^\/threads\/([a-f0-9-]+)\/messages$/);if(match){const id=uuid(match[1]);const {data:thread,error}=await db.from('ah_threads').select('*').eq('id',id).maybeSingle();if(error)bad('Servicio no disponible',503);if(!thread||(a.role!=='administrator'&&thread.owner_id!==a.id))bad('Conversación no encontrada',404);if(req.method==='GET')return result({messages:checked(await db.from('ah_messages').select('*').eq('thread_id',id).order('created_at').limit(500))});if(req.method==='POST'){await rate('message:'+a.id,60,3600);const saved=await db.from('ah_messages').insert({thread_id:id,sender:a.role==='administrator'?'administrador':'cliente',body:str(b.message,2000)}).select('*').single();return result({message:checked(saved)},201);}}
 return result({error:'Ruta no encontrada'},404);
 }catch(e){const err=e as any;return result({error:err.status?err.message:'Servicio temporalmente no disponible. Intenta nuevamente.'},err.status||500)}});
