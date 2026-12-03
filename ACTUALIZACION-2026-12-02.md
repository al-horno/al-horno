# Al Horno — personalización y cajas de regalo

## Añadido

Personalización por producto: base, sabor, relleno, cobertura, salsa y empaque. Cada grupo admite opciones activas/inactivas, recargos enteros en COP, selección obligatoria y eliminación. No se crean opciones ni precios de ejemplo. Las opciones sin precio se identifican como pendientes de cotización.

Cajas configurables por producto: capacidades diferentes para cada tamaño, catálogo de postres permitidos, cantidades, vista previa con fotografías, empaque, tarjeta/dedicatoria y cantidad de cajas. La fecha de entrega se elige en el carrito con las reglas de programación existentes.

El precio base de una caja representa la caja vacía. Se agregan sus recargos de tamaño, personalización y contenido. La tarjeta usa la dedicatoria del pedido; cualquier recargo de empaque debe configurarse expresamente. El administrador debe establecer los precios reales antes de ofrecer una caja.

Las secciones “Crea tu propio postre” y “Arma tu caja de regalo” solo aparecen cuando hay productos disponibles configurados. Los favoritos abren las opciones cuando un postre requiere personalización, en lugar de agregar una configuración incompleta.

## Seguridad y compatibilidad

La API recalcula cada precio, comprueba capacidades y productos permitidos y rechaza contenidos anidados, opciones inexistentes y precios manipulados. Los pedidos guardan una copia de las selecciones, nombres, precios y dedicatoria. El inventario suma las unidades dentro de las cajas y las compradas por separado; al confirmar descuenta todo en una transacción, y al cancelar devuelve una sola vez lo reservado.

Los productos y pedidos antiguos siguen funcionando sin configuración adicional. No se cambiaron precios, existencias ni contenidos reales durante las pruebas.

## Pruebas

- API aislada: personalización obligatoria, opciones desactivadas, recargos, contenido permitido, capacidad exacta, stock combinado, manipulación de precios y copia de la dedicatoria.
- Interfaz JSDOM: configurar empaque y caja desde administración, seleccionar contenido, comprobar total, cantidad y persistencia del carrito; compra normal, seguimiento y edición anteriores.
- PostgreSQL con tablas temporales y rollback: descuento de caja y contenido, sumas con compras individuales, rechazo por falta de stock sin descuento parcial y devolución única.
- Regresión: recuperación de cuentas, horarios y estados. No se enviaron correos, mensajes ni pedidos reales.

La revisión visual completa en dispositivos reales continúa pendiente. No se realizó una prueba de carga simultánea con varias conexiones.

## Publicación y archivos

Fuente: pages/pricing.js, customization.js, gift-box.js, admin-products.js, catalog.js, accounts.js, storefront.js, presentation.js, shop.css. Compilación: scripts/build-pages.mjs, docs/*.js, docs/*.css, index.html y carrito.html. Servidor: supabase/api.ts, pricing.js e inventory.sql. Pruebas: scripts/test-commerce.mjs y el harness DOM del workspace.

Migración aplicada: gift_box_inventory_contents; amplía el trigger de inventario, conserva pedidos y movimientos anteriores. inventory.sql contiene la definición completa idempotente actualizada; no se debe volver a sembrar el catálogo inicial.

Para compilar: `node scripts/build-pages.mjs`. GitHub Pages usa docs de main. En instalaciones existentes, aplica la definición actual de inventory.sql antes de desplegar la API. La API necesita api.ts, pricing.js, categories.js, shop-rules.js y photo.ts. Se conserva la autenticación interna y la configuración previa de verify_jwt.

Para configurar: Cuenta → Administrar → Productos. Abre “Personalización y empaques” o “Caja de regalo personalizable”, define las opciones, tamaños, capacidades y postres reales, y guarda. Al agregar un tamaño, pulsa “Actualizar tamaños de caja” y fija su capacidad.

## Alcance pendiente de la solicitud integral

Esta entrega completa el personalizador y las cajas; no completa todas las 50 secciones. Siguen pendientes cupones, tarjetas regalo con saldo, puntos y recompensas, mascota, ruleta, Adviento, cuestionario, notificaciones, moderación ampliada, videos incrustados administrables, historial administrativo integral, PWA y modo oscuro. El frontend de esta entrega se publica en GitHub; no se afirma haber actualizado Sites.
