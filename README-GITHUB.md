# Publicar Bingo Buby con GitHub Pages

## Qué archivos subir

Sube estos archivos a la raíz del repositorio:

- `index.html`
- `manifest.json`
- `service-worker.js`
- `icon.svg`

`index.html` contiene todo el código de la aplicación: HTML, CSS y JavaScript.

## Opción recomendada: hacerlo desde la web de GitHub

1. Entra en [github.com](https://github.com) y crea una cuenta si no tienes una.
2. Pulsa **New repository**.
3. Ponle un nombre, por ejemplo `bingo-buby`.
4. Selecciona **Public** si quieres usar GitHub Pages gratis sin restricciones.
5. Pulsa **Create repository**.
6. Dentro del repositorio, pulsa **Add file → Upload files**.
7. Arrastra los cuatro archivos del proyecto.
8. Pulsa **Commit changes**.
9. Abre **Settings → Pages**.
10. En **Build and deployment**, selecciona:
    - **Source**: `Deploy from a branch`
    - **Branch**: `main`
    - Carpeta: `/ (root)`
11. Pulsa **Save**.

GitHub tardará unos segundos en publicar la aplicación. La dirección será parecida a:

```text
https://TU_USUARIO.github.io/bingo-buby/
```

## Abrirla en el iPhone

1. Abre esa dirección en Safari del iPhone.
2. Pulsa el botón **Compartir**.
3. Selecciona **Añadir a pantalla de inicio**.
4. Activa **Abrir como app web** si aparece esa opción.
5. Pulsa **Añadir**.

También puedes abrir la URL en Chrome para iPhone y crear un acceso directo desde **Compartir → Añadir a pantalla de inicio**.

## Usar la versión actual

Abre https://moreto84.github.io/bingo-buby/?v=7. En Configuración aparece **Versión 7**.
Si ya tenías la app abierta, ciérrala y vuelve a abrir ese enlace con conexión a Internet.

## Compartir una partida

1. En el primer dispositivo, abre **Configuración → Crear partida compartida**.
2. Pulsa **Copiar enlace** o **Compartir…** y abre ese mismo enlace en los demás dispositivos.
3. Debe aparecer **Conectada · sincronización en tiempo real**.

Marcar, desmarcar, última bola, animación y reiniciar la partida se sincronizan. **Nueva partida** pide confirmación y limpia el tablero de todos los participantes. **Salir de la partida compartida** deja al resto jugando y convierte este tablero en una partida local.

Hace falta Internet para compartir. La aplicación pausa nuevas pulsaciones si pierde conexión y vuelve a consultar el tablero cuando se reconecta. Un cambio enviado justo antes de una desconexión puede quedar pendiente; se indicará en pantalla. El enlace permite modificar la partida a quien lo tenga y dura 30 días. Comparte solo con tus jugadores. Los números de bingo se guardan en Firebase; las imágenes de la cámara permanecen en cada dispositivo.

## Cámara

La aplicación intenta activar la cámara trasera al abrirse. Acepta el permiso de cámara del navegador. Desde el engranaje superior puedes elegir cámara, activarla de nuevo o girar la imagen. El zoom está junto a la imagen. En horizontal, el tablero aparece a la izquierda y la cámara a la derecha.

## Firebase

Proyecto: `bingo-buby`, plan **Spark**, sin facturación. Usa Authentication anónima y Realtime Database en `europe-west1`. La configuración web pública está en `index.html`; no contiene claves de administrador. Las reglas publicadas están en `firebase/database.rules.json`.

Las reglas exigen un invitado autenticado y el enlace aleatorio completo de la partida, impiden listar todas las partidas y validan el formato del tablero. Los enlaces caducan para nuevas escrituras a los 30 días; los registros no se eliminan automáticamente.

Si modificas las reglas, publícalas también en Firebase Console → Realtime Database → Reglas. Subir el archivo a GitHub conserva la copia, pero no cambia por sí solo las reglas activas.

Los cambios de la web publicados en la rama `main` se despliegan mediante GitHub Pages. Mantén actualizada la versión de caché en `service-worker.js` cuando publiques una nueva versión.
