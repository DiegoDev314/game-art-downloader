# Desktop application

The desktop application is the same interface in a window of its own, for people who do not have
Node.js. It is built with [Electron](https://www.electronjs.org) and packaged for Windows (x64).

## Contents

1. [How it works](#1-how-it-works)
2. [Security rules](#2-security-rules)
3. [Differences from the website](#3-differences-from-the-website)
4. [Run and package](#4-run-and-package)
5. [Publish a version](#5-publish-a-version)
6. [Limits](#6-limits)

---

## 1. How it works

The interface is the normal build (`dist/`). The main process (`desktop/main.ts`) opens it at
`app://game-art-downloader/`, a private scheme that only its window can use, and answers every
request of the page:

- `/api/proxy` goes to the same proxy as the Vite servers (`createProxyHandler`, with the hosts of
  the providers and `createNodeFetch`).
- Any other path is a file of `dist/`.

There is no local server and no open port. Requests to the stores leave from the computer of the
user: the application needs no Cloudflare Worker.

| File                       | Function                                                                |
|----------------------------|-------------------------------------------------------------------------|
| `desktop/main.ts`          | Window, menus, links, single instance, notice of a new version.         |
| `desktop/appHandler.ts`    | Answers the requests of the page: proxy, files and their security headers. |
| `desktop/updates.ts`       | Asks GitHub for the latest published release.                           |
| `desktop/texts.ts`         | Texts shown outside the page, in the nine languages.                    |
| `desktop/resources/icon.png` | Icon, drawn from `public/favicon.svg`.                                |
| `vite.desktop.config.ts`   | Bundles the main process into `dist-desktop/main.js`.                   |
| `electron-builder.yml`     | Packages, languages and hardening options (fuses).                      |

Preferences and the inspection cache belong to the origin `app://game-art-downloader`. Do not
change it: the users would lose them.

## 2. Security rules

- The page is sandboxed and has no access to Node.js or Electron: there is no preload script.
- The [rules of the proxy](proxy.md#3-security-rules) apply unchanged.
- The Content Security Policy only allows scripts, styles and fonts of the application, data from
  the proxy, and pictures over HTTPS. The inline script of `index.html` is allowed by its hash,
  computed when the page is served.
- The window never leaves the application. Links open in the browser of the user, `https:` only.
- The only permission granted is writing to the clipboard, to copy links.
- The fuses of Electron turn off the Node.js mode and the debugger of the program, and make it run
  only its own archive.

## 3. Differences from the website

- **Share link** copies the link of the store page, because the address of the application means
  nothing to someone else (`buildShareUrl`).
- Windows asks where to save each file, starting in the downloads folder (`askWhereToSave`).
- When it starts, it asks `api.github.com` for the latest release, once. A newer version is
  announced one time, with a link to its page; nothing is downloaded or installed by itself. A copy
  run from the sources does not ask.

## 4. Run and package

Electron needs Node.js 22.12 or later. It downloads its program the first time.

| Script                    | Function                                                               |
|---------------------------|------------------------------------------------------------------------|
| `npm run desktop:build`   | Builds the interface and the main process.                             |
| `npm run desktop:start`   | Builds and opens the application from the sources.                     |
| `npm run desktop:package` | Builds the installer and the portable version for Windows, in `release/`. |

Do not set `VITE_PROXY_URL` for these builds: the security policy blocks any other proxy.

- `Game-Art-Downloader-Setup-<version>.exe` installs for the current user, without administrator
  rights.
- `Game-Art-Downloader-Portable-<version>.exe` runs without installing. It still keeps the
  preferences in the profile of the user (`%APPDATA%`).

## 5. Publish a version

1. Set the version in `package.json` (`npm version <version> --no-git-tag-version`) and merge it
   into `main`.
2. Tag that commit `v<version>` and push the tag. The workflow "Desktop application"
   (`.github/workflows/release-desktop.yml`) builds the packages, installs and
   opens them on a clean machine, and prepares a **draft** release with them and their checksums.
3. Try the files of the draft, and publish it. From then on, the older versions announce it.

To try the packages without a release, launch the workflow by hand and download its artifact.

Publish the corrections of Electron too: Dependabot proposes them, but the users only get them with
a new version of the application.

## 6. Limits

- **The packages are not signed.** Windows SmartScreen shows "Windows protected your PC" until the
  file is known; the user must select **More info → Run anyway**. Signing needs a certificate.
- **Only Windows x64.** macOS needs a paid Apple developer account to open without warnings.
- **The proxy settings of Windows are ignored** by the requests to the stores, which use the
  Node.js client. The previews do follow them.
- **A cancelled request that has no answer yet** goes on until the store answers, or 60 seconds at
  most: Electron does not tell the main process. Once the answer starts, cancelling stops it.
