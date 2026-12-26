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

## Cámara

Al estar publicada en `https://`, Chrome o Safari podrán solicitar permiso para acceder a la cámara. Cuando aparezca la aplicación:

1. Pulsa el engranaje del Panel B.
2. Selecciona la cámara.
3. Pulsa **Activar cámara**.
4. Acepta el permiso del navegador.

Si cambias el código más adelante, actualiza los archivos en GitHub y espera unos segundos. Si el iPhone sigue mostrando una versión antigua, cierra la aplicación web y vuelve a abrirla.
