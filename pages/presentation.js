// Business-owned presentation, shared through the existing settings endpoint.
(() => {
 const footer=document.querySelector('footer'),hero=$('hero'),title=hero.querySelector('h1'),intro=title.nextElementSibling;
 const originalTitle=title.innerHTML,originalIntro=intro.textContent;
 const featured=document.createElement('section');featured.className='featured-section';featured.hidden=true;hero.after(featured);
 const builders=document.createElement('section');builders.className='builder-section';builders.hidden=true;$('catalogo').after(builders);
 const channel=document.createElement('section');channel.id='youtube-channel';channel.className='channel-section';footer.before(channel);
 const maintenance=document.createElement('div');maintenance.className='notice';maintenance.setAttribute('role','status');maintenance.hidden=true;document.querySelector('header').after(maintenance);
 const countdown=document.createElement('p');countdown.className='season-countdown';countdown.hidden=true;hero.querySelector('.hero-note').before(countdown);
 function render(){
  maintenance.hidden=!AlHornoShopRules.orderPolicy(shopSettings.orderPolicy).maintenance;maintenance.textContent='Estamos preparando algo delicioso. ¡Volveremos pronto! Por ahora no recibimos nuevos pedidos.';
  const s=shopSettings,p=AlHornoShopRules.presentation(s.presentation),active=AlHornoShopRules.seasonActive(s);
  document.body.classList.toggle('christmas',active);document.body.classList.toggle('season-decorations',active&&p.decorations);
  title.innerHTML=active?'La magia de la Navidad<br><em>también sale del horno</em>':originalTitle;
  intro.textContent=active?'Comparte momentos especiales con quienes más quieres y endulza tus celebraciones con nuestros postres artesanales':originalIntro;
  const day=AlHornoShopRules.today(),year=Number(day.slice(0,4)),christmas=year+'-12-25';
  const remaining=Math.ceil((Date.parse(christmas+'T00:00:00-05:00')-Date.now())/86400000);
  countdown.hidden=!active||remaining<0;countdown.textContent=remaining>0?'Faltan '+remaining+' días para Navidad':'¡Feliz Navidad!';
  channel.hidden=!p.youtube;channel.innerHTML=p.youtube?'<span class="eyebrow">CONOCE AL HORNO</span><h2>Detrás de cada dulce sabor</h2><p>Descubre cómo preparamos nuestros postres, conoce nuestras recetas y acompáñanos en cada creación</p><a class="btn" href="'+escapeText(p.youtube)+'" target="_blank" rel="noopener noreferrer">Visita nuestro canal de YouTube ↗</a>':'';
  let grid=footer.querySelector('.footer-grid');if(!grid){const privacy=footer.querySelector('.privacy-info');footer.replaceChildren();grid=document.createElement('div');grid.className='footer-grid';footer.append(grid);if(privacy)footer.append(privacy);const note=document.createElement('small');note.textContent='Precios en pesos colombianos · San Gil, Santander';footer.append(note);}
  const instagram=s.instagram||'https://www.instagram.com/alhorno5193/';
  grid.innerHTML='<div><img class="brand-logo" src="./assets/al-horno-logo.webp" alt="Al Horno" width="1942" height="809" loading="lazy"><p>Horneamos tus antojos</p><p>Postres para disfrutar y compartir en San Gil.</p></div><div><h3>Explora</h3><a href="./index.html">Inicio</a><a href="./index.html#catalogo">Nuestros postres</a><a href="./carrito.html">Tu carrito</a><button type="button" id="footer-account" class="text-button">Tu cuenta y pedidos</button></div><div><h3>Contacto</h3><p>San Gil, Santander, Colombia</p><a href="https://wa.me/573222798084" target="_blank" rel="noopener">WhatsApp · 322 2798084 ↗</a><a href="#business-info">Horario y cobertura</a></div><div><h3>Síguenos</h3><a href="'+escapeText(instagram)+'" target="_blank" rel="noopener">Instagram ↗</a>'+(p.youtube?'<a href="'+escapeText(p.youtube)+'" target="_blank" rel="noopener">YouTube ↗</a>':'')+'<a href="#privacy-info">Privacidad y uso de datos</a></div>';
  $('footer-account').onclick=()=>window.AlHornoAccount.open();const privacy=footer.querySelector('.privacy-info');if(privacy)privacy.id='privacy-info';
  const isDetail=location.hash.startsWith('#producto/'),isCart=/\/carrito(?:\.html)?\/?$/.test(location.pathname);channel.hidden=channel.hidden||isDetail||isCart;
  const picks=products.filter(p=>p.featured&&p.available);featured.hidden=!picks.length||isDetail||isCart;
  featured.innerHTML=picks.length?'<span class="eyebrow">ELEGIDOS POR AL HORNO</span><h2>Postres destacados</h2><div class="best-strip">'+picks.map(p=>'<a href="#producto/'+escapeText(p.id)+'"><img src="'+escapeText(p.img)+'" alt="" loading="lazy" width="120" height="100"><span>'+escapeText(p.name)+'</span><strong>'+money(p.salePrice??p.price)+'</strong></a>').join('')+'</div>':'';
  const custom=products.filter(p=>p.available&&p.customization?.length&&!p.giftBox?.enabled),boxes=products.filter(p=>p.available&&p.giftBox?.enabled);
  builders.hidden=isDetail||isCart||(!custom.length&&!boxes.length);
  builders.innerHTML=(custom.length?'<div><span class="eyebrow">A TU GUSTO</span><h2>Crea tu propio postre</h2><p>Elige un postre y personaliza sus sabores, rellenos o empaque. Verás el precio antes de agregarlo.</p><label>Tu postre<select id="builder-product">'+custom.map(p=>'<option value="'+escapeText(p.id)+'">'+escapeText(p.name)+'</option>').join('')+'</select></label><a class="btn" id="builder-open" href="#producto/'+escapeText(custom[0].id)+'">Personalizar mi postre →</a></div>':'')+(boxes.length?'<div><span class="eyebrow">PARA REGALAR</span><h2>Arma tu caja de regalo</h2><p>El contenido y los empaques elegidos se suman al precio de la caja. Puedes añadir una dedicatoria y programar la entrega.</p><div class="best-strip">'+boxes.map(p=>'<a href="#producto/'+escapeText(p.id)+'"><img src="'+escapeText(p.img)+'" alt="" width="120" height="100" loading="lazy"><span>'+escapeText(p.name)+'</span><strong>Caja desde '+money(p.salePrice??p.price)+'</strong></a>').join('')+'</div></div>':'');
  if($('builder-product'))$('builder-product').onchange=e=>{$('builder-open').href='#producto/'+encodeURIComponent(e.target.value)};
 }
 window.addEventListener('ah-catalog-ready',render);window.addEventListener('hashchange',render);if(products.length)render();
})();
