# Libro de vuelo UAS: diseño

Estado: aprobado con dos cambios del piloto (contar todos los vuelos; sin distinción día/noche). Este documento no contiene datos personales porque irá en un repositorio público.

## Para qué
Mantener al día el libro de vuelo de un piloto UAS sin teclear cada vuelo, y generar el Excel en su formato habitual cuando haya que presentarlo.

**Objetivos**
- Pasar los vuelos de AirData al libro con unos pocos toques.
- Distinguir vuelos con número de operador personal y del Servicio.
- Exportar un Excel con el mismo formato que el actual, salvo la columna única de aterrizajes.
- Que ningún dato de vuelo o personal salga del iPhone sin que el piloto lo decida.

**Fuera de alcance:** sincronización sin intervención (exige AirData Enterprise), App Store, varios usuarios, mapas, telemetría y Face ID en la primera versión.

**Sería un fracaso si:** aparece un dato real en GitHub, se pierde el histórico, o la app escribe en el libro algo que el piloto no ha revisado.

## Enfoques considerados
| Enfoque | Ventaja | Inconveniente |
|---|---|---|
| **A. Botón en Safari (elegido)** | Gratis; usa la sesión ya abierta; sin contraseñas | Depende del diseño de la web de AirData |
| B. CSV de cada vuelo | Descarga oficial | Uno a uno; sus campos documentados no incluyen carpeta ni dron |
| C. Informe del plan Pro | Exportación oficial conjunta | De pago; sin confirmar que incluya la carpeta |

La API oficial se descarta porque requiere el plan Enterprise.

## Piezas
1. **Botón «Pasar al libro».** Un favorito de Safari con el código dentro (no descarga nada de fuera).
2. **App «Libro de vuelo».** Web app instalada en la pantalla de inicio, publicada con GitHub Pages; funciona sin conexión.

Una web app instalada no comparte almacenamiento con Safari, así que los vuelos pasan por el portapapeles: «Copiar» en AirData, «Pegar» en la app.

## Recorrido
1. En AirData, abrir la lista de vuelos y tocar el favorito.
2. Un panel pregunta desde qué fecha; propone la de la última vez.
3. El botón consulta las fichas de esos vuelos una a una, con pausa entre ellas, y muestra el progreso. Solo lee: nunca edita ni borra.
4. «Copiar N vuelos». Si alguna ficha falla, dice cuál y copia el resto.
5. En la app, «Pegar vuelos». Aparecen las salidas propuestas.
6. El piloto revisa, corrige y guarda. Nada entra en el libro sin este paso.

    Salida propuesta                         1 de 3
    01/12/2026   09:18 - 10:59       4 vuelos
    Lugar        [ Vuelo prueba              ]  <- revisar
    Dron         Mavic 3 Thermal
    Operador     ( Personal )  (*Servicio*)
    Actividad    [ texto habitual            ]
    Observac.    [ texto habitual            ]
                         [ Guardar en el libro ]

## Datos que se leen de cada vuelo
Identificador, nombre de carpeta, fecha y hora de salida, tiempo en aire y modelo de dron. No se leen coordenadas ni dirección.

## Reglas
- **Fila:** una por día, carpeta y dron. Una carpeta de varios días se reparte por la fecha real de cada vuelo.
- **Salida / llegada:** primer despegue / último despegue más su duración.
- **Tiempo de vuelo:** suma de tiempos en aire, en horas, minutos y segundos; se repite en «Piloto al mando».
- **Operador:** `*` al final de la carpeta = Servicio; sin `*` = Personal. Siempre editable con un toque.
- **Lugar:** nombre de la carpeta sin fecha ni `*`. Si es una misión y no un sitio, el piloto lo corrige y puede moverlo a Actividad.
- **Sin carpeta:** lugar y operador quedan vacíos y son obligatorios antes de guardar.
- **Vuelos muy cortos:** cuentan todos, también los de segundos, como vuelo y como aterrizaje.
- **Aterrizajes:** un solo número por fila, igual al número de vuelos. No se distingue día y noche.
- **Dron:** cada modelo se asocia una vez al texto y número de serie del libro. Modelo desconocido, o varios drones del mismo modelo: pregunta.
- **Duplicados:** se descartan por identificador. Si el histórico ya tiene una salida ese día, avisa y pregunta.
- **Cambios posteriores en AirData:** no alteran lo guardado; se ofrecen como diferencia.

## Histórico
Se carga el Excel actual desde el iPhone. Las filas se conservan tal cual y las dudosas se señalan: fecha imposible o desordenada, llegada anterior a la salida, tiempo volado superior a la franja, filas incompletas. Se pide confirmar el operador de cada fila, con «Personal» como propuesta.

## Excel
- Parte de una plantilla vacía con las dos hojas, celdas combinadas, anchos, estilos y fórmulas del original. La plantilla del repositorio no lleva ningún dato.
- Único cambio respecto al original: «Aterrizajes» pasa a ser una sola columna. Se eliminan «Día» y «Noche», y el resto de columnas y fórmulas se desplazan. Al cargar el histórico se suman ambas.
- Si hay más filas que huecos, se añaden con el mismo estilo, y los totales y la firma bajan ajustando sus fórmulas.
- Filtros: Todo, Personal o Servicio, y rango de fechas opcional.
- Portada: con filtro, el número de ese operador. En «Todo», el personal, y cada fila indica su operador al principio de Observaciones.
- Se entrega con el menú Compartir del iPhone (Archivos, correo, imprimir).

## Privacidad
- El repositorio contiene código, plantilla vacía y vuelos de prueba inventados. Los números de operador, licencia, serie, nombre, dirección y nombre del Servicio se escriben en el teléfono.
- Datos cifrados en el iPhone con una clave derivada del código de acceso. Se bloquea al pasar a segundo plano.
- La app tiene bloqueadas por política de seguridad las conexiones a cualquier servidor que no sea el suyo. Sin analítica ni recursos externos.
- Una comprobación automática impide publicar archivos Excel, salvo la plantilla, o textos con aspecto de número de operador, licencia o serie.
- Commits con la dirección «noreply» de GitHub. El nombre de usuario de GitHub sí será visible en la dirección de la app.
- Límite conocido: mientras se copian, los vuelos están en el portapapeles. La app ofrece vaciarlo tras pegar.

## Copias de seguridad
Archivo cifrado con contraseña propia, guardado donde elija el piloto. La app lo recuerda tras cada importación si la última copia tiene más de 30 días. Sin código de acceso ni copia, los datos no se pueden recuperar.

## Riesgos y orden de trabajo
1. **Primero, prueba del botón.** No se ha visto el código interno de AirData ni si permite favoritos con código. Se hace un botón de diagnóstico que copia la estructura de la página con letras y cifras sustituidas; el piloto lo ejecuta y devuelve el resultado. Si el favorito no funciona, se intenta con un Atajo de iOS. Si tampoco, se vuelve a decidir entre B y C antes de seguir.
2. Reglas, histórico y Excel, con pruebas automáticas.
3. Pantallas, cifrado y copias.
4. Publicación y prueba en el iPhone del piloto.

Si la página de AirData cambia, el botón debe avisar de que no la reconoce, nunca copiar datos a medias en silencio. Como respaldo, la app permite añadir una salida a mano.

## Comprobación
- Pruebas automáticas con vuelos inventados para cada regla.
- El Excel generado se compara con el original en estructura, estilos y fórmulas, descontando la columna eliminada.
- Prueba completa en navegador en tamaño iPhone 13. El funcionamiento en AirData y en el iPhone real lo confirma el piloto.

## A criterio de quien lo construya
Bibliotecas, estructura del código, aspecto visual y formato interno, respetando lo anterior.
