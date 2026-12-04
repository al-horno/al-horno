# Al Horno — ampliación del 3 de diciembre de 2026

## Funciones incorporadas

- Cupones: importe fijo o porcentaje, mínimos, fechas, productos/categorías, límites y validación transaccional al crear el pedido.
- Club: reglas configurables, puntos solo por compras entregadas de cuentas registradas, historial, progreso, canjes idempotentes y cumpleaños opcional. Los cupones obtenidos pertenecen a la cuenta que los ganó.
- Ruleta gratuita: premios reales configurables, pesos, existencias, fechas y máximo diario; una participación por cuenta/día. Adviento: 24 casillas con bloqueo de fechas en America/Bogota; el servidor no entrega contenido futuro.
- Tarjetas de regalo: emisión administrativa, diseño, destinatario, dedicatoria, saldo, vencimiento y desactivación. El saldo se descuenta al crear el pedido y se devuelve una sola vez al cancelar. No se acepta su saldo en la opción de pedido únicamente por WhatsApp.
- Opiniones verificadas: foto opcional, almacenamiento privado y moderación antes de publicar las opiniones nuevas. Se conservan las opiniones anteriormente publicadas.
- Avisos dentro de la tienda: preferencias voluntarias para pedidos, disponibilidad, promociones y puntos. No se implementó envío automático de publicidad por correo, WhatsApp ni notificaciones push fuera de la aplicación.
- Mascota original en SVG, mensajes editables, cuestionario basado en datos del catálogo, sección de productos recién preparados con vencimiento y videos de YouTube/Shorts sin reproducción automática.
- Temporadas con fechas, banner, imagen, color, productos, vista previa local y contador navideño. Modo claro/oscuro/sistema, manifiesto y service worker con pantalla sin conexión; no guarda API ni datos privados en Cache Storage.
- Fotos de opciones/empaques, repetir pedidos con precios y disponibilidad actuales, inventario y movimientos, clientes paginados, conteos reales e historial administrativo protegido.
- Herramientas administrativas agrupadas por tema.

## Configuración necesaria del negocio

En **Administrar → Negocio**, configura los precios, premios, tasas de puntos, videos y contenido que realmente ofreces. El club, la ruleta y Adviento se mantienen apagados hasta configurarlos. No se crearon descuentos, premios, productos ni reseñas ficticios.

La API pública devolvió **0 productos activos**. Los 20 registros existentes tienen marca de eliminación entre el 2 de diciembre a las 9:04 y 9:06 p. m., hora de Colombia. Se conservaron esas decisiones y los pedidos históricos. Para vender, crea los productos reales desde Productos.

Las tarjetas se emiten después de verificar manualmente su pago o autorizar un obsequio. No existe cobro electrónico automático de tarjetas, Nequi o PayPal.

## Comprobaciones

- Pruebas de API en entorno aislado: permisos, cálculo autoritativo, existencias, versiones, horarios, recuperación de contraseña, personalización y compatibilidad con pedidos anteriores.
- Interfaz ejecutada con JSDOM: compra invitada, totales, seguimiento, configuración del club, creación de recompensas, emisión de tarjetas, enlaces de videos, editor de temporada y tema oscuro.
- PostgreSQL real en tablas temporales con rollback: crédito y canje de puntos una sola vez, cupón de otra cuenta rechazado, stock de premios, casillas futuras bloqueadas, saldo de tarjetas sin sobregiro, devolución única y avisos por consentimiento/propietario. No se hicieron compras reales de prueba.
- La revisión de seguridad mantiene las tablas internas accesibles únicamente mediante el servidor. La advertencia previa de protección contra contraseñas filtradas sigue pendiente en Supabase Auth.

## Archivos y publicación

Frontend: `pages/` y salida generada `docs/`; API y migraciones: `supabase/`; constructor y pruebas: `scripts/`.

Para futuras actualizaciones: ejecutar `node scripts/build-pages.mjs`, las pruebas `test-commerce.mjs`, `test-recovery.mjs` y `test-orders-v2.mjs`; publicar `docs/` en GitHub Pages. La Edge Function necesita los seis archivos `api.ts`, `pricing.js`, `shop-rules.js`, `categories.js`, `photo.ts` y `marketing-rules.js`.

Las migraciones nuevas son `coupons.sql`, `loyalty.sql`, `campaigns.sql`, `gift-cards.sql`, `experience.sql` y `management.sql`, en ese orden. Ya se aplicaron en el proyecto conectado; no es necesario volver a ejecutarlas para esta entrega.

Esta entrega publica GitHub Pages. No sustituye por sí sola el frontend antiguo alojado en `.chatgpt.site`.

## Límites de la verificación

Las pruebas automatizadas no equivalen a probar compras reales en todos los teléfonos. La instalación PWA depende del navegador; la interfaz ofrece el botón cuando este lo permite. La interfaz y la API controlan la visibilidad y los permisos; los premios requieren configuración real antes de probar participaciones comerciales.
