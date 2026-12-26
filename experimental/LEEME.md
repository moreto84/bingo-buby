# Bingo Buby · Cámara automática

Versión de prueba independiente de la web habitual. No sustituye el `index.html`, el manifiesto ni la caché de la versión principal.

## Uso

1. Abre esta versión desde su dirección HTTPS y permite el acceso a la cámara. En el iPhone se intentará usar la cámara trasera.
2. Pulsa **Activar lectura**, junto a la imagen. La primera carga descarga el motor de reconocimiento y puede tardar unos segundos.
3. Acerca una sola bola: el número debe quedar **recto, completo y centrado dentro del recuadro**. Haz que ocupe aproximadamente la mitad de la altura del recuadro. Si no enfoca, aleja la bola y usa el zoom.
4. Mantenla quieta. Tras al menos tres lecturas coincidentes durante un mínimo de 1,4 segundos, se marcará el número, aparecerá la bola grande y quedará amarilla y negra.
5. Retira la bola para mostrar la siguiente. Si no se rearma al retirarla, pulsa **Siguiente bola**.

Puedes seguir tocando los números a mano. Si el lector se equivoca, pulsa **Pausar lectura** y toca el número para corregirlo. Una lectura de un número ya marcado nunca lo desmarca. Mientras la misma bola siga visible, tampoco deshace una corrección manual.

El lector se pausa al abrir la configuración, cambiar de cámara, entrar o salir de una partida compartida, reiniciar una ronda o dejar la aplicación en segundo plano. Pulsa **Activar lectura** para reanudarlo.

## Partidas compartidas

Conserva el Firebase existente y sus reglas. No hay que cambiar de plan ni activar facturación. En **Configuración → Crear partida compartida** puedes generar un enlace de esta versión. Los números reconocidos se guardan mediante la misma operación de marcado que usa el tablero y se transmiten al resto de participantes.

Las partidas recordadas por esta versión se guardan por separado de las de la versión habitual. La cámara sigue siendo local en cada dispositivo.

## Consejos y límites

- Diseñado para números oscuros impresos sobre una bola clara, con buena luz y sin reflejos.
- Centra el número, no toda la escena. El lector lee números; no identifica físicamente el objeto como una bola ni comprueba qué salió del bombo.
- Muestra una bola cada vez y evita que aparezcan otros números en el recuadro.
- El 6 y el 9 son ambiguos si la bola está boca abajo. Coloca el número en su orientación correcta.
- Una lectura de poca confianza se descarta. Si un número no se reconoce, cambia ligeramente la distancia o márcalo a mano.
- Es una versión experimental: no se ha probado todavía con tus bolas físicas ni con tu iPhone. No se garantiza acertar todas las lecturas.
- El reconocimiento se calcula en el dispositivo con Tesseract.js 7. Las imágenes no se envían a Firebase ni a un servicio de reconocimiento. Se descargan los archivos del motor y el modelo desde jsDelivr. Hace falta Internet para la carga inicial y para sincronizar partidas; el reconocimiento sin conexión no está garantizado.

## Publicación en el repositorio existente

Sube **la carpeta `experimental` completa** a la raíz del repositorio `moreto84/bingo-buby`, manteniendo su nombre y sus archivos dentro de ella. No subas su contenido encima de los archivos de la raíz.

Tras el despliegue correcto de GitHub Pages, la dirección prevista será:

`https://moreto84.github.io/bingo-buby/experimental/?v=vision-1`

La versión de siempre conservará su dirección. En ajustes hay un enlace para volver a ella. Para instalar esta versión por separado en el iPhone, abre su dirección publicada y usa **Compartir → Añadir a pantalla de inicio**.

Este paquete es el código preparado para publicar; su entrega no significa que ya esté subido a GitHub.

## Comprobaciones realizadas

- 19 pruebas de lógica, estado del lector y conexión con las funciones de marcado: superadas.
- 90 imágenes sintéticas con un número por imagen: 89 aceptadas correctamente y una lectura (11) descartada por baja confianza; ninguna marca incorrecta aceptada en esa muestra.
- Imágenes con 91, 123 y sin número: descartadas.
- Pruebas ejecutadas con Tesseract.js 7 y el modelo inglés LSTM disponible en el entorno de desarrollo. El modelo distribuido por CDN puede dar resultados diferentes.
- Las imágenes de prueba son números planos, no fotografías de bolas. Estos resultados no representan una tasa de acierto con cámaras reales.
- La cámara física, la interfaz en el iPhone, las descargas del CDN y la sincronización de esta variante publicada siguen pendientes de prueba de extremo a extremo.

## Archivos

`index.html` conserva el tablero y Firebase y añade un adaptador de marcado seguro. `vision.mjs` controla la cámara y el OCR. `vision-core.mjs` valida las lecturas y evita repeticiones. `vision.css`, `manifest.json`, `service-worker.js` e `icon.svg` pertenecen solo a esta variante.

La caché utiliza el prefijo `buby-vision-` y su alcance es esta carpeta, para no borrar la caché principal.

Documentación del motor: https://github.com/naptha/tesseract.js/blob/master/docs/api.md
