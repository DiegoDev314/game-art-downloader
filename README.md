# Game Art Downloader

Web para encontrar, previsualizar y descargar las imágenes oficiales de un juego a partir del
enlace de su página en **PlayStation Store** o **PlayStation.com**: portadas, capturas,
ilustraciones y logotipos, en su resolución original y empaquetados en un ZIP.

![Resultados agrupados por tipo, con las imágenes excluidas atenuadas](docs/screenshot.png)

- Detecta automáticamente todas las imágenes de la página (no hay que guardarlas una a una).
- Las clasifica por tipo y muestra cada una con sus proporciones reales.
- Muestra la resolución real de cada original y oculta las copias de una misma imagen (aunque
  tengan otro enlace, formato o resolución), conservando la de mayor resolución.
- Permite elegir cuáles descargar, ampliarlas, copiar su enlace directo o descargarlas sueltas.
- Incluye las imágenes de los DLC del juego, cada uno en su propia sección plegable. El juego
  base aparece enseguida y los DLC se añaden cuando están listos.
- Ordena por proporción, por resolución o como en la página, y compara cada duplicado lado a
  lado con la imagen conservada.
- Índice de secciones plegable en un icono, enlace a la página de cada DLC, selección por rangos
  (Mayús + clic) y selectores de juego y DLC.
- Enlaces compartibles (`?url=…`) y preferencias que se recuerdan en el navegador.
- También funciona con copias de Internet Archive (`web.archive.org/web/<fecha>/<enlace>`), útil para
  recuperar el arte que un juego tenía en otra época.
- Genera un ZIP ordenado por carpetas (`covers/`, `screenshots/`, `dlc/<nombre del DLC>/`…) con un `sources.txt` opcional
  que enlaza cada archivo con su URL original.
- Interfaz en 7 idiomas: inglés (Reino Unido y EE. UU.), español, portugués (Brasil), ruso,
  francés y japonés.

## Puesta en marcha

Requisitos: Node.js 20.19 o superior.

```bash
npm install
npm run dev        # http://localhost:5173
```

Para usar la versión optimizada:

```bash
npm run build
npm run preview    # http://localhost:4173
```

Ambos comandos incluyen el proxy local, así que no hace falta arrancar nada más.

| Script              | Qué hace                                       |
| ------------------- | ---------------------------------------------- |
| `npm run dev`       | Servidor de desarrollo con el proxy integrado. |
| `npm run build`     | Comprobación de tipos y build de producción.   |
| `npm run preview`   | Sirve la build con el proxy integrado.         |
| `npm test`          | Tests unitarios (Vitest).                      |
| `npm run lint`      | Linter (oxlint).                               |
| `npm run typecheck` | Solo comprobación de tipos.                    |

## Cómo funciona

1. El navegador no puede leer `store.playstation.com` ni descargar imágenes de
   `image.api.playstation.com` directamente, porque estos servidores no permiten CORS. Por eso
   todas las peticiones pasan por un **proxy** (`/api/proxy?url=…`) que solo acepta hosts de
   PlayStation.
2. El **proveedor** de la web correspondiente lee la página:
   - **PlayStation Store** incrusta sus datos en JSON y describe cada imagen como
     `{ role, type, url }`. El rol indica el tipo exacto (`MASTER`, `PORTRAIT_BANNER`,
     `SCREENSHOT`, `LOGO`…). La URL sin parámetros es el original (por ejemplo, capturas de
     3840×2160); `?w=440` da una miniatura.
   - **PlayStation.com** sirve su arte desde Adobe Scene7 (`gmedia.playstation.com`). Sin
     parámetros solo devuelve 400 px, así que se descarga con `?$native$&bfc=off` (resolución
     nativa y formato original) y `--t` para conservar la transparencia de los logotipos. Estas
     páginas también incluyen los datos de la Store, que se aprovechan.
3. El caso de uso normaliza el resultado: elimina duplicados, ordena por categoría y asigna
   nombres de archivo estables (`cover-portrait-01`, `screenshot-03`…).
4. Al exportar, las imágenes se descargan en paralelo (4 a la vez), se empaquetan sin
   recomprimir y se guardan como `<Título del juego>.zip`. Si alguna falla, se informa y el
   resto se descarga igualmente.

## Arquitectura

Arquitectura hexagonal ligera: el dominio no depende de React, del navegador ni de PlayStation.
La descripción técnica completa (en inglés) está en [docs/TECHNICAL.md](docs/TECHNICAL.md).

```
proxy/                       Proxy CORS (se ejecuta en Node o en Cloudflare Workers)
  core/                      Manejador Fetch independiente de la plataforma + lista blanca de hosts
  adapters/                  Plugin de Vite (dev/preview) y Worker de Cloudflare
src/
  core/                      Dominio y casos de uso: sin dependencias externas
    domain/                  ImageAsset, ExtractionResult, AppError
    ports/                   Interfaces: HttpClient, ImageProvider, ArchiveWriter, FileSaver…
    services/                ImageExtractionService, ZipExportService, ProviderRegistry…
    naming/                  Estrategia de nombres de archivo
  providers/                 Una carpeta por web. index.ts es el punto de extensión
    shared/                  HtmlPageProvider (plantilla), utilidades HTML/JSON-LD
    playstation/             PlayStation Store y PlayStation.com
  infrastructure/            Implementaciones de los puertos: fetch, fflate, descarga, portapapeles
  i18n/                      react-intl: catálogos ICU tipados, carga diferida, detección de idioma
  features/                  UI por funcionalidad: search, gallery, export, notifications, layout
  shared/ui/                 Componentes básicos (Button, Alert, ProgressBar…)
  app/                       Composition root, contexto de servicios y App
```

**Patrones utilizados**

| Patrón                        | Dónde                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| Strategy                      | `ImageProvider` (una estrategia por web) y `FileNamingStrategy`.                          |
| Registry + Chain of Resp.     | `ProviderRegistry` elige el primer proveedor que reconoce la URL.                         |
| Template Method               | `HtmlPageProvider.extract()` descarga la página y delega en `parse()`.                    |
| Adapter                       | `FetchHttpClient`, `FflateArchiveWriter`, `AnchorFileSaver`, adaptadores del proxy.       |
| Dependency Injection          | `compositionRoot.ts` + `ServicesContext`; los providers reciben el `HttpClient` por método. |
| State machine / Reducer       | `searchReducer` y `selectionReducer` (lógica pura, testeada sin React).                   |
| Observer                      | Notificaciones: los casos de uso publican y `Toaster` las muestra.                        |

**SOLID**

- **S**: cada clase hace una cosa (descargar, nombrar, empaquetar y guardar son piezas distintas).
- **O**: una web nueva o un idioma nuevo se añaden sin tocar el código existente.
- **L**: cualquier `ImageProvider`, `HttpClient` o `ArchiveWriter` es intercambiable (los tests usan dobles).
- **I**: `ProviderDescriptor` (datos) y `ImageExtractor` (comportamiento) están separados. El proxy solo necesita el primero.
- **D**: los casos de uso dependen de interfaces (`core/ports`) y nunca de `fetch`, `fflate` o el DOM.

## Añadir una web nueva

1. Crea `src/providers/<web>/<Web>Provider.ts`. Si la información está en el HTML, extiende
   `HtmlPageProvider`:

   ```ts
   export class ExampleProvider extends HtmlPageProvider {
     override readonly id = 'example';
     override readonly displayName = 'Example Store';
     override readonly pageHosts: readonly string[] = ['store.example.com'];
     override readonly assetHosts: readonly string[] = ['cdn.example.com'];

     override exampleUrl(locale: string): string {
       return `https://store.example.com/${locale}/game/123`;
     }

     override canHandle(url: URL): boolean {
       return url.hostname === 'store.example.com' && url.pathname.includes('/game/');
     }

     protected override parse(html: string): ProviderResult {
       // Devuelve el título y las imágenes (DiscoveredImage[]) encontradas en el HTML.
     }
   }
   ```

   Si la web tiene una API JSON, implementa `ImageProvider` directamente.
2. Regístralo en `src/providers/index.ts`.

Con eso la interfaz lo lista como web compatible y el proxy autoriza sus hosts. Los proveedores
deben ser código puro (sin DOM ni `import.meta.env`), porque también se cargan en
`vite.config.ts` y en el Worker.

## Añadir un idioma

1. Copia `src/i18n/messages/en-GB.ts` a `src/i18n/messages/<código>.ts`, tipa el objeto como
   `Messages` y tradúcelo. El compilador avisa si falta o sobra alguna clave.
2. Añádelo a `SUPPORTED_LOCALES` en `src/i18n/locales.ts`.

Los tests comprueban que cada mensaje es ICU válido, que usa los mismos parámetros que el
original y las formas de plural del idioma (por ejemplo, `one/few/many` en ruso). El idioma se
elige por `?lang=`, por la preferencia guardada o por el navegador, en ese orden.

## Publicar en GitHub Pages (opcional)

GitHub Pages solo sirve archivos estáticos y no puede ejecutar el proxy. Para publicarlo:

1. Despliega el proxy como Cloudflare Worker (plan gratuito). En `proxy/wrangler.toml`, pon tu
   origen en `ALLOWED_ORIGINS` (por ejemplo, `https://tu-usuario.github.io`) y ejecuta:

   ```bash
   npx wrangler deploy --config proxy/wrangler.toml
   ```

2. En el repositorio, crea la variable `VITE_PROXY_URL` con la URL del Worker
   (*Settings → Secrets and variables → Actions → Variables*) y elige *GitHub Actions* como
   origen en *Settings → Pages*.
3. Lanza manualmente el workflow **Deploy to GitHub Pages**. Calcula la ruta base
   (`BASE_PATH`) a partir del nombre del repositorio.

Para probar una build contra un proxy remoto en local, copia `.env.example` a `.env.local`.

## Seguridad del proxy

- Solo acepta URLs `https` de los hosts que declaran los proveedores. Valida también cada
  redirección, para que no se pueda usar como proxy abierto ni para llegar a la red local.
- No reenvía cookies ni cabeceras de autenticación.
- Devuelve las páginas como `text/plain` y con `Content-Security-Policy: sandbox`, para que un
  HTML ajeno nunca pueda ejecutarse en tu origen.
- Corta las peticiones que tardan más de 60 s y aborta la descarga si el navegador la cancela.

## Aviso

Herramienta no oficial, sin relación con Sony Interactive Entertainment. Las imágenes pertenecen
a sus respectivos propietarios: úsalas respetando sus condiciones.
