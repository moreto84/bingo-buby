# Bingo Buby · Cámara automática 2

Actualización de la variante `experimental`. Conserva el tablero, la animación de la última bola y las partidas compartidas existentes.

## Qué cambia

- Busca la bola en toda la imagen visible, incluidos los bordes. El antiguo recorte central podía dejar fuera una bola situada abajo.
- Localiza cifras oscuras sobre una superficie clara, con un contorno compatible con una bola. Recorta y amplía solo esas cifras antes de leerlas.
- Usa como referencia una bola cuyo diámetro ocupe aproximadamente el 10–20 % del lado corto de la imagen. Descarta cifras menores del 3,2 % de ese lado y da prioridad a las bolas mayores. Este filtro reduce las lecturas del fondo, pero no garantiza eliminarlas en cualquier escena.
- El círculo sigue la bola detectada. Si hay dos candidatas de tamaño parecido, espera a que quede solo una.
- Comprueba que no desaparezca una cifra al leer un número de dos dígitos.
- Mide el movimiento y la retirada en la zona de la bola, para que el movimiento de otras personas en el fondo no sea lo que determine la lectura.

## Uso

1. Abre esta variante desde su dirección HTTPS y permite el acceso a la cámara. En el iPhone se intentará usar la cámara trasera.
2. Comprueba que bajo el título aparezca **Cámara automática · v2**. En Configuración figura **Versión Cámara 2 · Base 7**.
3. Pulsa **Activar lectura**. La primera carga descarga el motor de reconocimiento y puede tardar unos segundos.
4. Muestra una sola bola clara, con el número recto, completo y enfocado. Puede estar en cualquier zona de la imagen. Usa una distancia similar a la muestra de calibración; si no enfoca, aléjala un poco y ajusta el zoom.
5. Mantenla quieta. Tras al menos tres lecturas coincidentes durante un mínimo de 1,4 segundos, se marcará el número, aparecerá la bola grande y quedará amarilla y negra.
6. Retira la bola para mostrar la siguiente. Espera al mensaje **Muestra la siguiente bola**. Si no se rearma, pulsa **Siguiente bola** después de retirarla.

Puedes seguir tocando los números a mano. Si el lector se equivoca, pulsa **Pausar lectura** y toca el número para corregirlo. Una lectura de un número ya marcado nunca lo desmarca. Mientras la misma bola siga visible, tampoco deshace una corrección manual.

La lectura se pausa al abrir la configuración, cambiar de cámara, entrar o salir de una partida compartida, reiniciar una ronda o dejar la aplicación en segundo plano. Pulsa **Activar lectura** para reanudarla.

## Partidas compartidas y privacidad

Utiliza el Firebase existente; no cambia el plan ni activa facturación. Los números reconocidos se guardan mediante la misma operación de marcado que usa el tablero y se transmiten al resto de participantes. La cámara sigue siendo local en cada dispositivo.

Las imágenes se procesan en el dispositivo con Tesseract.js 7. No se envían a Firebase ni a un servicio de reconocimiento. El motor y el modelo se descargan desde jsDelivr. Hace falta Internet para la carga inicial y para sincronizar partidas; el reconocimiento sin conexión no está garantizado.

La fotografía privada utilizada para calibrar no se incluye en el paquete ni debe subirse al repositorio público.

## Límites

- Necesita números oscuros sobre una bola clara, buena luz y ausencia de reflejos fuertes.
- Los filtros buscan una forma y tamaño compatibles, pero no certifican que el objeto sea una bola ni qué número salió del bombo.
- El 6 y el 9 son ambiguos si la bola está boca abajo. Coloca el número en su orientación correcta.
- Una lectura de poca confianza se descarta. Si un número no se reconoce, cambia ligeramente la distancia o márcalo a mano.
- La calibración con una foto no sustituye una prueba con la cámara física del iPhone. Esta versión sigue siendo experimental.

## Publicación

Reemplaza **la carpeta `experimental` completa** en la raíz del repositorio `moreto84/bingo-buby`. Mantén su nombre y sus archivos dentro de ella. No subas su contenido encima del `index.html` de la raíz.

La carpeta `tests` es opcional para el repositorio y no se necesita para ejecutar la web. No hace falta ejecutar Bash, instalar programas ni activar facturación para usar la aplicación.

Después de un despliegue correcto de GitHub Pages:

https://moreto84.github.io/bingo-buby/experimental/?v=vision-2

Si no aparece el distintivo **v2**, cierra la aplicación instalada y abre este enlace en una pestaña nueva con Internet. Recarga la página. El paquete contiene un nombre nuevo de caché y direcciones versionadas para el código del lector.

La versión de siempre conserva su dirección. En ajustes hay un enlace para volver a ella. La entrega de este paquete no implica que ya se haya publicado.

## Comprobaciones de Cámara 2

- 28 pruebas de lógica, localización, geometría, estado del lector y adaptador de marcado: superadas.
- Foto aportada: lectura correcta de **49**.
- 16 casos derivados de esa foto: 11 lecturas correctas de 49 al variar resolución, luz, compresión, encuadre y fondo; 5 casos de control descartados (sin bola, solo números pequeños, dos bolas similares y bola demasiado alejada). Son variantes de una única foto, no 16 bolas reales diferentes.
- 90 bolas sintéticas con cifras del 1 al 90: 86 lecturas correctas, 4 descartadas (5, 51, 54 y 57), ninguna marca incorrecta aceptada en esa muestra.
- Otros 4 controles sintéticos: 0, 91, 123 y bola sin número, descartados.
- OCR comprobado con Tesseract.js 7 y el modelo inglés LSTM local del entorno de desarrollo. El modelo distribuido por CDN puede dar resultados diferentes.
- Pendiente: prueba de Cámara 2 publicada y lectura en directo con el iPhone. No se presenta el resultado de estas pruebas como una tasa de acierto con cámaras reales.

Para repetir las comprobaciones en un entorno de desarrollo con Node, Sharp y Tesseract.js instalados:

```
node --test tests/vision/core.test.mjs tests/vision/controller.test.mjs tests/vision/locator.test.mjs
node tests/calibration/photo-regression.cjs RUTA_A_LA_FOTO_PRIVADA
node tests/calibration/synthetic-balls.cjs
```

Los scripts de OCR usan `/usr/share/tesseract-ocr/5/tessdata` por defecto. Se puede indicar otra carpeta local mediante `BUBY_MODEL_PATH`.

## Archivos

`index.html` contiene el tablero y Firebase. `ball-locator.mjs` localiza y prepara las cifras. `vision.mjs` controla la cámara y el OCR. `vision-core.mjs` valida las lecturas y evita repeticiones. `vision.css`, `manifest.json`, `service-worker.js` e `icon.svg` pertenecen solo a esta variante.

La caché utiliza el prefijo `buby-vision-` y su alcance es esta carpeta; no borra la caché principal.

Documentación del motor: https://github.com/naptha/tesseract.js/blob/master/docs/api.md
