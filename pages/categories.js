// Category identities remain stable when renamed or transferred.
(() => {
 const fail=m=>{throw Object.assign(Error(m),{status:409})};
 function validate(rules=[]){
  if(!Array.isArray(rules)||rules.length>100)fail('Puedes configurar hasta 100 categorías.');
  const ids=new Set(),names=new Set();const result=rules.map(r=>{
   if(!r||typeof r.key!=='string'||!r.key.trim()||r.key.length>60||ids.has(r.key))fail('Identificador de categoría repetido o inválido.');ids.add(r.key);
   const name=typeof r.name==='string'?r.name.trim():'';if(!name||name.length>60)fail('Escribe un nombre de categoría de hasta 60 caracteres.');
   const replacement=r.replacement||'';if(typeof replacement!=='string')fail('Selecciona la categoría de destino.');
   if(!replacement){const normalized=name.toLocaleLowerCase('es');if(names.has(normalized))fail('Los nombres de categoría deben ser diferentes.');names.add(normalized);}
   return {key:r.key,name,hidden:r.hidden===true,replacement};
  });
  for(const r of result){const seen=new Set([r.key]);let p=r;while(p.replacement){if(seen.has(p.replacement))fail('Las categorías no pueden trasladarse en círculo.');seen.add(p.replacement);p=result.find(x=>x.key===p.replacement);if(!p)fail('La categoría de destino no existe.');}}
  return result;
 }
 function resolve(rules,name){let r=rules.find(x=>x.key===name)||rules.find(x=>!x.replacement&&x.name===name);if(!r)return {key:name,name,hidden:false};const seen=new Set();while(r.replacement){if(seen.has(r.key))fail('Revisa las categorías del negocio.');seen.add(r.key);r=rules.find(x=>x.key===r.replacement);if(!r)fail('Revisa las categorías del negocio.');}return r;}
 function collect(rules,products){const list=structuredClone(rules||[]);for(const p of products)if(!list.some(r=>r.key===p.cat||(!r.replacement&&r.name===p.cat)))list.push({key:p.cat,name:p.cat,hidden:false,replacement:''});return list;}
 globalThis.AlHornoCategories={validate,resolve,collect};
})();
