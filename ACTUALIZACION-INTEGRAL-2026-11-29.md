# Al Horno — avance de la actualización integral

Esta entrega es un avance comprobado, no la finalización de las 50 secciones solicitadas.

## Implementado

- Eliminación lógica y ocultación de productos, con confirmación, control de versión y permisos de administrador. Los pedidos conservan sus datos históricos.
- Edición de fotos también para productos ocultos. No se admiten modificaciones de productos eliminados.
- Toppings editables, eliminables y activables, mínimos y máximos validados al comprar. Eliminados los toppings y tamaños adicionales inventados por valores predeterminados.
- Catálogo exclusivamente remoto, sin regresar a un catálogo estático antiguo al fallar la conexión. Actualización pública cada 30 segundos mientras la pestaña está visible y comprobación adicional al comprar.
- Categorías con identidad estable: creación, nombre, orden, ocultación y traslado de productos al eliminar. Las transferencias se guardan como relaciones; no reescriben pedidos. Rechazo de ciclos y conflictos de edición.
- Carrito separado, fotos, estado vacío, validación de precios y existencias. Conserva pedidos por web y preparación del mensaje de WhatsApp.
- Menú móvil sin navegación superior duplicada; carrito identificado con icono de carrito y soporte compacto. Corrección del patrón HTML de registro para expresiones regulares Unicode v.
- Pie de página, enlaces de Instagram y YouTube, acceso a privacidad y cuenta. YouTube enlaza al canal; no reproduce videos automáticamente.
- Temporada navideña configurable, intervalo de fechas en Colombia, adornos discretos, textos de Navidad y regreso a la identidad habitual. No se activó ni se inventó una promoción.
- Favoritos en este navegador, accesibles desde Cuenta y el catálogo; añadir al carrito o elegir opciones cuando haga falta. No hay sincronización de favoritos entre cuentas o dispositivos todavía.
- Búsqueda por nombre, descripción, categoría e ingredientes, sugerencias y filtros de precio/disponibilidad.
- Existencias opcionales por producto; si están vacías, no hay control de stock. Descuento atómico al confirmar, rechazo de existencias insuficientes y devolución única al cancelar. Historial de movimientos protegido.
- Preparación mínima, días cerrados, capacidad diaria configurable y mantenimiento. Se conservan los horarios existentes. La capacidad y el mantenimiento se verifican en PostgreSQL, además de las comprobaciones de la API.

## Causas corregidas

No existía DELETE para productos. La carga alternativa de products.json podía mostrar información anterior. Los valores predeterminados del código añadían toppings no configurados. El patrón de usuario no escapaba el guion para la sintaxis actual de HTML. Los menús de escritorio y móvil estaban visibles simultáneamente. Las nuevas operaciones usan validación del servidor y control de versiones; editar desde versiones anteriores no borra los campos nuevos ausentes.

## Archivos

Fuente en pages: admin-products.js, admin-categories.js, categories.js, admin-shop.js, accounts.js, catalog.js, pricing.js, shop-rules.js, shop.js, shop.css, storefront.js, presentation.js, explore.js.
Compilación: scripts/build-pages.mjs y sus archivos generados en docs, incluidos index.html y carrito.html.
Servidor: supabase/api.ts, pricing.js, shop-rules.js, categories.js, inventory.sql, order-capacity.sql.
Pruebas: scripts/test-commerce.mjs; pruebas de interfaz aislada mantenidas en el workspace work/check-commerce-ui.mjs y su harness.

## Base de datos y despliegue

Migraciones aplicadas en Supabase: inventory_confirmed_orders y order_capacity_and_maintenance. Son aditivas; no eliminan ni reemplazan usuarios, productos o pedidos. Tabla ah_inventory_movements con RLS, sin acceso directo para anon/authenticated. Triggers con SECURITY INVOKER y permisos de service_role. Dos índices para las consultas de capacidad.

API publicada: al-horno-api versión 14. Se mantiene la autenticación interna para clientes, invitados y administradores. La función conserva verify_jwt=false porque valida identidad y permisos dentro de la API.

No ejecutes schema.sql o catalog-schema.sql para actualizar una tienda existente: son archivos iniciales y contienen el catálogo inicial. Para una instalación existente solo corresponden las dos migraciones nuevas, si no están ya aplicadas.

## Pruebas realizadas

- test-commerce.mjs: precios, roles falsificados, permisos, conflictos, eliminación persistente, toppings vacíos/inactivos/límites, categorías, historial, idempotencia, pedidos y fallos de conexión.
- test-recovery.mjs: recuperación y sesión, sin correos ni contraseñas reales modificadas.
- test-orders-v2.mjs: horarios, domingo cerrado, fechas futuras y estados.
- JSDOM: edición administrativa, compra de invitado, carrito, seguimiento, precios entre navegadores aislados, categorías/catálogo, favoritos, filtros, temporada y registro; rutas .html y rutas sin extensión.
- PostgreSQL: stock, confirmación repetida, rechazo por stock, cancelación única, cupos diarios, duplicados y mantenimiento. Pruebas en tablas temporales dentro de transacciones revertidas. No se insertaron pedidos reales.
- API pública tras publicar: catalog 200 con 20 productos; products/categories sin sesión 401. Dos triggers presentes y cero movimientos de inventario reales creados por las pruebas.

No se hizo una prueba concurrente de carga con múltiples conexiones. El bloqueo de filas y el orden de adquisición están implementados; no se afirma que una prueba de carga haya pasado.
La vista previa visual del navegador no pudo conectar con el servidor local. La interfaz pasó las pruebas DOM; falta revisión visual completa en móviles reales.

## Publicación y uso

GitHub Pages utiliza docs en main. Para recompilar: node scripts/build-pages.mjs. Para pruebas unitarias/API aislada: node scripts/test-commerce.mjs, node scripts/test-recovery.mjs y node scripts/test-orders-v2.mjs.
En Cuenta → Administrar → Productos están los productos, toppings y categorías. En Negocio están temporada, programación y mantenimiento. Introduce únicamente existencias, límites y tiempos reales.
El sitio de Sites comparte el backend, pero este avance del frontend se publica en GitHub Pages; no se afirma haber actualizado el despliegue de Sites.

## Trabajo que todavía falta

Personalizador completo (bases, rellenos y empaques), constructor de cajas, cupones, tarjetas regalo, club de puntos/canjes, ruleta promocional, Adviento, mascota, cuestionario, moderación/fotos en opiniones, notificaciones opt-in, videos administrables incrustados, bloque de productos recién preparados, auditoría administrativa integral, PWA y modo oscuro. El calendario y seguimiento previos se conservaron; estos pendientes no se presentan como funciones conectadas.
Los favoritos por ahora son locales. Las pruebas de carga y visuales en dispositivos reales siguen pendientes.
