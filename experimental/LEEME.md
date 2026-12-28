# Bingo Buby · Cámara 3

Versión experimental adaptada al juego de bolas de la fotografía de referencia, con lectura rápida y OCR de apoyo.

## Cambios

- Modelo ligero de 171 ejemplos de cifras extraídos de las 90 bolas. Se usan las cifras oscuras de las bolas; las etiquetas blancas impresas debajo quedan fuera del entrenamiento.
- Reconocimiento local por comparación de formas, con ejemplos reales de la tipografía, sus inclinaciones y deformaciones. El modelo ocupa aproximadamente 45 KB antes de compresión.
- La lectura rápida arranca sin descargar Tesseract. El OCR general se carga solo después de dos observaciones estables que el lector rápido no resuelve.
- Las lecturas rápidas requieren al menos 3 coincidencias durante un mínimo de **600 ms**. Antes se exigían 1.400 ms. El intervalo entre análisis baja de 450 a 150 ms y la imagen de análisis se limita a 720 píxeles en su lado mayor.
- El OCR conserva una confirmación más lenta, de 1.100 ms. Una lectura OCR solo se acepta si las cifras segmentadas concuerdan también con las referencias aprendidas.
- Mejor agrupación de las dos cifras de una bola inclinada, para no leer solo una de ellas. Si las lecturas discrepan o la imagen es dudosa, no se marca nada.
- La retirada exige varios fotogramas sin la bola y un cambio en su zona. Una bola mantenida delante de la cámara no genera marcas repetidas.

Los 600 ms son la espera mínima de confirmación, no una promesa de tiempo total en el iPhone: a ella se añaden el enfoque, la captura y el procesamiento. Las lecturas que necesitan OCR pueden tardar más, especialmente durante su primera descarga.

## Uso

1. Abre la versión publicada por HTTPS. Comprueba **Cámara automática · v3** bajo el título y **Versión Cámara 3 · Base 7** en Configuración.
2. Permite la cámara y pulsa **Activar lectura**.
3. Muestra una sola bola, con el número completo, derecho y enfocado. Como referencia, el diámetro debería ocupar aproximadamente el 10–20 % del lado corto de la imagen. Puede estar en cualquier zona visible.
4. Mantenla quieta hasta que se marque. Retírala y espera al mensaje **Muestra la siguiente bola**. Si no se rearma, pulsa **Siguiente bola** después de retirarla.
5. Si una bola tarda en leerse, gírala ligeramente para que sus dos cifras miren a la cámara y evita reflejos. El 6 y el 9 deben estar orientados correctamente.

El tablero manual sigue disponible. Para corregir una marca, pausa la lectura y toca el número. La cámara solo marca: nunca desmarca por sí sola. El marcado, la animación y la sincronización entre dispositivos usan el mismo adaptador que antes.

El lector se pausa al abrir ajustes, cambiar de cámara o partida, reiniciar una ronda o dejar la aplicación en segundo plano.

## Datos y límites

Las imágenes se procesan en el dispositivo. Firebase recibe los cambios de la partida, no las imágenes de la cámara. No se modifica la facturación ni el proyecto Firebase.

El archivo del modelo contiene únicamente formas numéricas normalizadas y sus etiquetas; no contiene la fotografía original, personas ni el fondo. Las fotografías y los recortes de trabajo no se incluyen en el paquete ni deben subirse al repositorio público.

Esta adaptación se ha hecho con una única fotografía del conjunto. Algunas cifras aparecen curvadas, bajas o giradas en esa imagen. No equivale a entrenar con miles de vídeos de cámaras y no garantiza todas las lecturas. El modelo está pensado para este juego concreto de bolas claras con números oscuros. Las lecturas dudosas se descartan y se pueden marcar a mano.

La aplicación evita marcar el tablero completo de la foto como si fuera una bola en primer plano. Los filtros de tamaño y forma reducen las lecturas del fondo, pero no certifican físicamente que cualquier objeto detectado sea una bola.

## Pruebas

| Comprobación | Resultado |
| --- | --- |
| Lógica, estado del lector, clasificación y adaptador de marcado | 39 pruebas superadas |
| 90 recortes con el encuadre original | 83 lecturas correctas; 7 descartadas; 0 equivocadas |
| Los mismos 90 recortes a menor tamaño | 84 correctas; 6 descartadas; 0 equivocadas |
| Los mismos 90 recortes girados 8° | 73 correctas; 17 descartadas; 0 equivocadas |
| Los mismos 90 recortes con menos luz | 81 correctas; 9 descartadas; 0 equivocadas |
| Total de 360 variantes | 321 correctas; 39 descartadas; 0 equivocadas aceptadas |
| Lecturas rápidas sin OCR en esas 360 variantes | 275 |
| Foto anterior e independiente de la bola 49, con 11 variaciones | 11 lecturas rápidas correctas |
| 5 controles de la foto anterior: sin bola, números pequeños, dos bolas y exceso de distancia | Descartados |
| Tablero completo a dos resoluciones, etiquetas solas y bola vacía | Descartados |

Los 360 casos proceden de la misma foto que aporta las referencias: **no son una evaluación independiente de precisión en vídeo**. Como comprobación adicional de las formas, al retirar del modelo todos los ejemplos de la bola examinada, se aceptaron 134 de 171 cifras correctamente y se descartaron 37, sin aceptar una etiqueta equivocada en esa comprobación.

La localización y clasificación rápida tardaron aproximadamente 6 ms de mediana y 10 ms en el percentil 95 en el entorno de desarrollo, sobre imágenes de 720 × 540. Es una medición de procesamiento en ese equipo, no del iPhone ni del tiempo total hasta marcar.

El OCR de prueba utiliza Tesseract.js 7 con el modelo inglés LSTM local. El modelo que se descarga desde el CDN puede dar resultados diferentes. Quedan pendientes la prueba de Cámara 3 publicada y la lectura en directo con el iPhone.

## Publicación

Reemplaza la carpeta **experimental completa** en `moreto84/bingo-buby`. Incluye los nuevos archivos `template-reader.mjs` y `ball-templates.mjs`. No reemplaces el `index.html` de la raíz.

Después del despliegue correcto de GitHub Pages:

https://moreto84.github.io/bingo-buby/experimental/?v=vision-3

Comprueba el distintivo **v3**. Si aún aparece v2, cierra la aplicación instalada y abre el enlace nuevo con Internet. La caché y las direcciones de los archivos del lector están versionadas. La entrega de este paquete no implica que ya se haya publicado.

No hace falta ejecutar Bash ni instalar software en Windows para usar o subir la aplicación. La carpeta `tests` es opcional para el repositorio y no se necesita para jugar.

## Reproducir el entrenamiento y las pruebas

Solo para desarrollo, con Node, Sharp y Tesseract.js instalados:

```
node --test tests/vision/*.test.mjs
node tests/training/extract.cjs RUTA_A_LA_FOTO_DEL_TABLERO
node tests/training/train.cjs
node tests/training/validate.cjs RUTA_A_LA_FOTO_DEL_TABLERO
node tests/calibration/photo-regression.cjs RUTA_A_LA_FOTO_ANTERIOR_DEL_49
```

La extracción está anotada para la fotografía proporcionada de 1080 × 1440, con las posiciones concretas de las 90 bolas. No sirve para cualquier foto nueva sin revisar las anotaciones. Los archivos `private-samples.json` y `private-contact-sheet.png` que genera son material local de entrenamiento y no se publican.

Los scripts de OCR usan `/usr/share/tesseract-ocr/5/tessdata` por defecto. Se puede indicar otra carpeta local mediante `BUBY_MODEL_PATH`.
