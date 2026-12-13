# Mapa de centros de buceo deportivo en Chile

Página web gratuita con los centros autorizados por la DGTM para **capacitación** (A-41/012) y **buceo guiado** (A-41/010). No es una página oficial.

Fuente: [listados de la DGTM](https://www.directemar.cl/directemar/intereses-maritimos/buceo-y-deportes-nauticos/buceo-deportivo/entidades-de-buceo-deportivo), actualización del 2 de octubre de 2026. Ubicaciones: © colaboradores de OpenStreetMap.

## Autoría y derechos

© 2026 Daniel Araos Alcayaga. Todos los derechos reservados sobre los textos, el código y el diseño propios de esta página.

No incluye lo que pertenece a terceros: los listados oficiales (DGTM), los mapas y coordenadas (colaboradores de OpenStreetMap, licencia ODbL), Leaflet (licencia BSD) y las tipografías de Google Fonts.

## Qué es cada archivo

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La página que ven los visitantes |
| `estilos.css` | Colores y tamaños |
| `vista-previa.png` | Imagen que aparece al compartir el enlace |
| `app.js` | Mapa, filtros, regiones, fichas, cifras del final y "Cerca de mí" |
| `datos.js` | Lee los CSV y une las entidades repetidas |
| `revisar.html` | Tu página de control: dice qué falta completar |
| `datos/centros.csv` | **El listado de la DGTM. Es el que se reemplaza** |
| `datos/entidades.csv` | Qué textos del listado corresponden al mismo centro |
| `datos/lugares.csv` | Coordenadas de cada lugar y si están verificadas |
| `datos/ubicaciones.csv` | Qué lugares corresponden a cada texto del listado |
| `datos/dominios_inexistentes.csv` | Dominios de correos y sitios web que ya no existen |

## Publicar en GitHub Pages (una sola vez)

1. Crea una cuenta gratuita en <https://github.com>. Tu nombre de usuario quedará en la dirección de la página.
2. Arriba a la derecha pulsa **+** y luego **New repository** (un repositorio es una carpeta en internet).
3. En **Repository name** escribe `mapa-buceo`. Déjalo en **Public**: es lo que permite publicar gratis. Pulsa **Create repository**.
4. Pulsa el enlace **uploading an existing file**.
5. Abre esta carpeta en tu computador, selecciona **todo lo que hay dentro** (incluida la carpeta `datos`) y arrástralo a la ventana. `index.html` debe quedar suelto, no dentro de otra carpeta.
6. Pulsa **Commit changes** ("guardar los cambios").
7. Entra a **Settings** y, en el menú lateral, a **Pages**.
8. En **Source** elige **Deploy from a branch**. En **Branch** elige `main` y `/ (root)`. Pulsa **Save**.
9. Espera unos minutos y recarga. Tu página quedará en `https://TU-USUARIO.github.io/mapa-buceo/`.

Ábrela en el celular y prueba "Cerca de mí": el navegador pedirá permiso para usar la ubicación.

## Actualizar cuando salga un listado nuevo

1. Descarga los dos PDF nuevos desde la página de la DGTM y conviértelos a un CSV **con las mismas columnas** que `datos/centros.csv`. Revisa la conversión: en la de octubre de 2026 una fila quedó con las columnas corridas.
2. Nombra el archivo exactamente `centros.csv`.
3. En GitHub entra a la carpeta `datos`, pulsa **Add file → Upload files**, arrastra el archivo y pulsa **Commit changes**. Reemplaza al anterior; GitHub conserva las versiones antiguas.
4. Espera unos minutos y abre `https://TU-USUARIO.github.io/mapa-buceo/revisar.html`.
5. Completa lo que indique esa página. Para editar un archivo en GitHub, ábrelo y pulsa el lápiz.

Lo que no haya cambiado conserva su unión y sus coordenadas. Un centro nuevo aparece en la lista de inmediato, aunque no en el mapa hasta que tenga un lugar.

### Completar un centro nuevo

**En `datos/entidades.csv`** agrega una línea con el texto tal como viene en el listado:

    texto_dgtm,id,nombre,contacto,motivo_union,aviso_direccion
    "BUCEO EJEMPLO Ana Pérez",buceo-ejemplo,Buceo Ejemplo,Ana Pérez,,

Si el centro ya existe con otro texto, usa su mismo `id` y quedarán unidos.

**En `datos/ubicaciones.csv`** agrega el texto del lugar (o de la dirección, si no indica lugar) y los `id` de los lugares, separados por un espacio:

    texto_dgtm,lugares,sin_ubicar
    "Caleta Quintay y Playa Nueva",quintay,Playa Nueva

**En `datos/lugares.csv`** agrega el lugar solo si no existe:

    id,nombre,latitud,longitud,region,precision,nota,fuente_osm
    playa-nueva,Playa Nueva,-33.12345,-71.12345,Valparaíso,por verificar,Centro del sector,

Para obtener las coordenadas, en Google Maps haz clic derecho sobre el punto (o mantenlo presionado en el celular) y copia los dos números. Usa punto decimal.

### Confirmar una ubicación "por verificar"

Corrige `latitud` y `longitud` en `datos/lugares.csv`, cambia `por verificar` por `exacta` y borra la nota. Ojo: el lugar lo comparten todos los centros que lo mencionan.

## Ver la página en tu computador

Con doble clic en `index.html` no carga, porque el navegador bloquea la lectura de los CSV. Abre la Terminal en esta carpeta, ejecuta `python3 -m http.server 8000` y visita <http://localhost:8000>.

## Cambiar colores o textos

Los colores están al comienzo de `estilos.css`. El título y los textos fijos están en `index.html`; la fecha del listado y las cifras salen solas de los CSV.

Si cambias `estilos.css`, `app.js` o `datos.js`, sube también el número (`?v=2`, `?v=3`…) que acompaña a esos archivos en `index.html`. Así los celulares no siguen mostrando la versión guardada. Con los CSV no hace falta.

## Criterios usados

- Los gráficos del final muestran siempre todo Chile, sin filtros. Son referenciales y salen solos de los CSV.
- Los totales por región cambian con los demás filtros. Un centro que trabaja en varias regiones se cuenta en cada una.
- Color de la boya: azul es capacitación, rojo es buceo guiado y mitad y mitad es ambas. Centro blanco: ubicación por verificar. El número indica cuántos centros hay. Las boyas cercanas se juntan y se separan al acercar el mapa.
- Se unieron filas cuando coinciden el nombre o la resolución, o el contacto junto con su teléfono, correo o dirección. Cada ficha conserva el texto original y, si los nombres diferían, el motivo de la unión.
- Centros con distinto nombre dentro de una misma lista se dejaron separados, aunque compartan dueño.
- Una ubicación es **exacta** solo si OpenStreetMap tiene ese lugar o ese número de calle. Es la posición del lugar, no necesariamente del local. Centros de pueblo, bahías y calles sin número quedan **por verificar**.
- La región del filtro es la del lugar en el mapa. Si el listado publica el centro bajo otra, la ficha lo dice.
- Teléfonos y correos incompletos se muestran tal cual, sin enlace. No se adivinan.
- Los correos y sitios cuyo dominio ya no existe se muestran sin enlace y con un aviso. La lista está en `datos/dominios_inexistentes.csv`, revisada el 13 de diciembre de 2026. Si un dominio vuelve a funcionar, borra su fila.
- `centros.csv` se cotejó celda por celda con los dos PDF de la DGTM. El CSV original tenía errores de transcripción (correos, teléfonos, actividades, regiones) que se corrigieron según el PDF.
- Columnas opcionales de `centros.csv`: `entidad`, `contacto` y `pagina_pdf`. Si un listado nuevo no las trae, la ficha muestra el texto completo. Varios correos o teléfonos en una celda se separan con ` | `.
- En buceo guiado, región de Coquimbo, las direcciones de las filas 27 a 33 y 36 a 40 parecen corridas una fila **en el propio PDF de la DGTM**. No se corrigieron: las fichas llevan un aviso.
