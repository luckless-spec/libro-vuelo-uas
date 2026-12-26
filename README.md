# Libro de vuelo

App para iPhone que lleva el libro de vuelo de un piloto a distancia de UAS a partir de los vuelos guardados en AirData UAV, y genera el Excel cuando hay que presentarlo.

## Privacidad

Este repositorio es público, pero solo contiene el programa. Los vuelos y los datos personales se guardan cifrados en el iPhone y no se envían a ningún servidor. En cada subida, un control automático avisa e impide publicar la app si encuentra algo que parezca un número de operador, de licencia o de serie, un correo o un Excel con datos.

El control reconoce formas conocidas, no nombres ni lugares, y actúa cuando el archivo ya está en GitHub: no subas aquí tu libro, tus copias ni capturas de pantalla.

## Instalar la app

1. Abre en Safari la dirección de la app: `https://luckless-spec.github.io/libro-vuelo-uas/`
2. Toca Compartir y «Añadir a pantalla de inicio».
3. Ábrela desde su icono y elige un código de acceso. Si lo olvidas, solo podrás recuperar el libro con una copia de seguridad.
4. En Ajustes, carga tu libro actual en Excel y marca qué salidas fueron del Servicio.

## Instalar el botón de AirData

1. En la app: Ajustes, Botón de AirData, «Copiar el botón».
2. En Safari, añade cualquier página a Favoritos con el nombre «Pasar al libro».
3. En Favoritos, mantenlo pulsado, toca Editar, borra la dirección y pega.

## Pasar vuelos al libro

1. Abre tu lista de vuelos en AirData con Safari y toca el favorito «Pasar al libro» en esa misma pestaña.
2. Elige desde qué fecha, espera a que lea los vuelos y toca «Copiar».
3. En la app, toca «Pegar vuelos», comprueba la lista de salidas nuevas y guárdalas.

Cada carpeta de AirData es una salida. Si su nombre termina en `*`, se propone el número de operador del Servicio; si no, el personal. Se puede cambiar siempre.

La pantalla Horas suma el tiempo por modelo de dron y por categoría; el Excel lleva esas mismas cifras en la hoja «Resumen de horas».

El botón solo lee. Funciona con el plan gratuito y depende de cómo es hoy la web de AirData: si cambia, avisará de que no la reconoce y habrá que actualizarlo.

## Para desarrollar

`npm ci`, `npm run build`, `npm test`, `npm run test:boton`, `npm run test:app` (las dos últimas necesitan Playwright).
