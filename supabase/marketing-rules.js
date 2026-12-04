(() => {
 const fail=m=>{throw Object.assign(Error(m),{status:400})};
 const integer=(x,min,max)=>{if(!Number.isSafeInteger(x)||x<min||x>max)fail('Revisa los valores numéricos.');return x;};
 function coupon(b){
  const code=String(b.code||'').trim().toUpperCase();if(!/^[A-Z0-9_-]{3,30}$/.test(code))fail('El código necesita 3–30 letras, números, guiones o guiones bajos.');
  if(!['percent','fixed'].includes(b.kind))fail('Selecciona el tipo de descuento.');
  const date=x=>{if(!x)return null;const d=new Date(x);if(!Number.isFinite(d.getTime()))fail('Revisa las fechas del cupón.');return d.toISOString()};
  const starts_at=date(b.starts_at),ends_at=date(b.ends_at);if(starts_at&&ends_at&&starts_at>=ends_at)fail('El vencimiento debe ser posterior al inicio.');
  const strings=(a,max)=>{if(!Array.isArray(a)||a.length>100||a.some(x=>typeof x!=='string'||!x.trim()||x.length>max))fail('Revisa los productos y categorías.');return [...new Set(a.map(x=>x.trim()))]};
  if(typeof b.conditions!=='string'||b.conditions.length>500)fail('Las condiciones admiten 500 caracteres.');
  return {code,kind:b.kind,amount:integer(b.amount,1,b.kind==='percent'?100:1000000),minimum:integer(b.minimum??0,0,1000000000),active:b.active===true,starts_at,ends_at,max_uses:b.max_uses==null?null:integer(b.max_uses,1,1000000),per_customer:b.per_customer==null?null:integer(b.per_customer,1,1000000),product_ids:strings(b.product_ids||[],40),categories:strings(b.categories||[],60),conditions:b.conditions.trim()};
 }
 function campaign(id,b){
  const text=(x,max,required=true)=>{if(typeof x!=='string'||x.length>max||(required&&!x.trim()))fail('Completa los textos de la promoción.');return x.trim();};
  const entry=(x,wheel)=>{const kind=x.kind;if(!['message','coupon','points','video','recipe','illustration'].includes(kind))fail('Tipo de sorpresa inválido.');const url=x.url?text(x.url,500):'';if(url&&!/^https:\/\//.test(url))fail('Usa un enlace HTTPS.');return {id:wheel?text(x.id,40):String(x.day),...(wheel?{weight:integer(x.weight,1,10000),stock:integer(x.stock,0,100000)}:{day:integer(x.day,1,24)}),kind,label:text(x.label,100),message:text(x.message||'',2000,false),url,value:['coupon','points'].includes(kind)?integer(x.value,1,kind==='coupon'?1000000:100000):0,minimum:integer(x.minimum??0,0,1000000000),validDays:integer(x.validDays??30,1,365)};};
  if(id==='wheel'){if(!/^\d{4}-\d{2}-\d{2}$/.test(b.start)||!/^\d{4}-\d{2}-\d{2}$/.test(b.end)||!Number.isFinite(Date.parse(b.start))||b.start>b.end)fail('Revisa las fechas de la ruleta.');if(!Array.isArray(b.prizes)||b.prizes.length>20||(b.enabled&&!b.prizes.length))fail('Configura al menos un premio antes de activar.');const prizes=b.prizes.map(x=>entry(x,true));if(new Set(prizes.map(x=>x.id)).size!==prizes.length)fail('Los identificadores de premios deben ser únicos.');return {enabled:b.enabled===true,start:b.start,end:b.end,dailyLimit:integer(b.dailyLimit,1,10000),conditions:text(b.conditions||'',1000,false),prizes};}
  if(id==='advent'){if(!Array.isArray(b.days)||b.days.length>24)fail('Revisa las casillas.');const days=b.days.map(x=>entry(x,false));if(new Set(days.map(x=>x.day)).size!==days.length)fail('Hay días repetidos.');return {enabled:b.enabled===true,year:integer(b.year,2026,2100),days};}fail('Promoción inválida.');
 }
 function experience(b){
  const txt=(x,max)=>{if(typeof x!=='string'||x.length>max)fail('Revisa los textos de apariencia.');return x.trim();};
  const features={};for(const k of ['mascot','quiz','fresh','videos','notifications','reviews'])features[k]=b.features?.[k]===true;
  const messages={};for(const k of ['welcome','added','loading','empty','thanks','recommend'])messages[k]=txt(b.messages?.[k]||'',200);
  if(!Array.isArray(b.videos)||b.videos.length>12)fail('Máximo 12 videos.');const videos=b.videos.map(v=>{if(!/^[\w-]{11}$/.test(v.id))fail('Usa el identificador de 11 caracteres del video de YouTube.');return {id:v.id,title:txt(v.title,100),description:txt(v.description||'',500),featured:v.featured===true};});
  if(!Array.isArray(b.products)||b.products.length>500)fail('Revisa los datos de los productos.');const products=b.products.map(p=>{const tags=(x)=>{if(!Array.isArray(x)||x.length>10)fail('Máximo 10 etiquetas por campo.');return x.map(t=>txt(t,40)).filter(Boolean);};const freshUntil=p.freshUntil?new Date(p.freshUntil).toISOString():null;return {id:txt(p.id,40),flavors:tags(p.flavors||[]),textures:tags(p.textures||[]),sweetness:txt(p.sweetness||'',40),freshUntil,badge:['','Recién horneado','Disponible hoy','Nuevo','Edición limitada'].includes(p.badge)?p.badge:''};});
  if(new Set(products.map(p=>p.id)).size!==products.length)fail('Hay productos repetidos.');
  let season=null;if(b.season){const s=b.season;if(!['christmas','halloween','valentine','newyear','mother','father','friendship','custom'].includes(s.theme))fail('Temporada inválida.');if(!/^\d{4}-\d{2}-\d{2}$/.test(s.start)||!/^\d{4}-\d{2}-\d{2}$/.test(s.end)||s.start>s.end||!Number.isFinite(Date.parse(s.start))||!Number.isFinite(Date.parse(s.end)))fail('Revisa las fechas de temporada.');if(!/^#[a-f0-9]{6}$/i.test(s.color))fail('Color inválido.');const image=txt(s.image||'',1000);if(image&&!image.startsWith('https://'))fail('La imagen debe usar HTTPS.');if(!Array.isArray(s.productIds)||s.productIds.length>100)fail('Revisa los postres de temporada.');season={enabled:s.enabled===true,theme:s.theme,start:s.start,end:s.end,color:s.color,image,title:txt(s.title||'',150),description:txt(s.description||'',500),snow:s.snow===true,lights:s.lights===true,countdown:s.countdown===true,productIds:s.productIds.map(x=>txt(x,40))};}
  return {features,messages,videos,products,season};
 }
 globalThis.AlHornoMarketingRules={coupon,campaign,experience};
})();
