import {readFile, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {app, BrowserWindow, dialog, Menu, nativeTheme, protocol, session, shell} from 'electron';
import {createNodeFetch} from '../proxy/adapters/nodeFetch.ts';
import {createProxyHandler} from '../proxy/core/createProxyHandler.ts';
import {collectProxyHosts, imageProviders} from '../src/providers/index.ts';
import {APP_ORIGIN, APP_SCHEME, createAppHandler, isAppUrl, isExternalPage} from './appHandler.ts';
import {desktopTexts, type DesktopTexts} from './texts.ts';
import {findUpdate} from './updates.ts';

/**
 * Main process of the desktop application. It shows the same interface as the website and answers
 * its requests, proxy included, through the private `app:` scheme: no local server and no port.
 * The page gets no access to Node.js or Electron (no preload script).
 */

let mainWindow: BrowserWindow | null = null;

// Before `ready`: a standard and secure scheme has an origin, storage, `fetch` and the clipboard.
protocol.registerSchemesAsPrivileged([
	{scheme: APP_SCHEME, privileges: {standard: true, secure: true, supportFetchAPI: true, stream: true}},
]);

// The previews load straight from the image servers: do not tell them the name of the application.
app.userAgentFallback = app.userAgentFallback
	.split(' ')
	.filter((token) => !token.startsWith('Electron/') && !token.startsWith(`${app.getName()}/`))
	.join(' ');

// One instance: two would compete for the same storage. The second one shows the first and ends.
if (app.requestSingleInstanceLock()) {
	app.on('second-instance', () => {
		if (mainWindow?.isMinimized()) mainWindow.restore();
		mainWindow?.focus();
	});
	app.on('window-all-closed', () => app.quit());
	void app.whenReady().then(start);
} else {
	app.quit();
}

async function start(): Promise<void> {
	const handler = createAppHandler({
		root: join(app.getAppPath(), 'dist'),
		proxy: createProxyHandler({allowedHosts: collectProxyHosts(imageProviders), fetchImpl: createNodeFetch()}),
		acceptLanguage: app.getPreferredSystemLanguages().join(',') || 'en',
	});
	protocol.handle(APP_SCHEME, handler);

	// The interface only needs to copy links.
	session.defaultSession.setPermissionRequestHandler((_contents, permission, decide) => decide(permission === 'clipboard-sanitized-write'));
	session.defaultSession.setPermissionCheckHandler((_contents, permission) => permission === 'clipboard-sanitized-write');

	askWhereToSave();

	// Hidden until Alt is pressed; it gives the shortcuts for zoom, reload and full screen.
	Menu.setApplicationMenu(Menu.buildFromTemplate([{role: 'fileMenu'}, {role: 'editMenu'}, {role: 'viewMenu'}]));

	mainWindow = createWindow();
	await mainWindow.loadURL(`${APP_ORIGIN}/`);
	// A copy run from the sources is not a published version.
	if (app.isPackaged) await announceUpdate(mainWindow);
}

/** Names the save dialog after the file (by default, after its `blob:` address) and keeps the last folder. */
function askWhereToSave(): void {
	let folder = app.getPath('downloads');
	session.defaultSession.on('will-download', (_event, item) => {
		const name = item.getFilename();
		item.setSaveDialogOptions({title: name, defaultPath: join(folder, name)});
		item.once('done', (_done, state) => {
			if (state === 'completed') folder = dirname(item.getSavePath());
		});
	});
}

function createWindow(): BrowserWindow {
	const window = new BrowserWindow({
		width: 1280,
		height: 860,
		minWidth: 380,
		minHeight: 480,
		autoHideMenuBar: true,
		// Avoids a flash before the first paint.
		backgroundColor: nativeTheme.shouldUseDarkColors ? '#21252d' : '#ffffff',
		webPreferences: {sandbox: true, contextIsolation: true, nodeIntegration: false},
	});
	const {webContents} = window;

	// Links open in the browser of the user; the window never leaves the application.
	webContents.setWindowOpenHandler(({url}) => {
		if (isExternalPage(url)) void shell.openExternal(url);
		return {action: 'deny'};
	});
	webContents.on('will-navigate', (event) => {
		if (!isAppUrl(event.url)) event.preventDefault();
	});

	webContents.on('context-menu', (_event, {isEditable, selectionText, editFlags}) => {
		if (!isEditable && !selectionText.trim()) return;
		void pageTexts(window).then(({cut, copy, paste, selectAll}) => {
			if (window.isDestroyed()) return;
			Menu.buildFromTemplate(isEditable ? [
				{role: 'cut', label: cut, enabled: editFlags.canCut},
				{role: 'copy', label: copy, enabled: editFlags.canCopy},
				{role: 'paste', label: paste, enabled: editFlags.canPaste},
				{type: 'separator'},
				{role: 'selectAll', label: selectAll},
			] : [{role: 'copy', label: copy}]).popup({window});
		});
	});

	window.on('closed', () => {
		mainWindow = null;
	});
	return window;
}

/** Texts in the language that the interface shows now. */
async function pageTexts(window: BrowserWindow): Promise<DesktopTexts> {
	const language: unknown = await window.webContents.executeJavaScript('document.documentElement.lang').catch(() => '');
	return desktopTexts([typeof language === 'string' ? language : '', ...app.getPreferredSystemLanguages()]);
}

/** Tells the user about a new version, once for each version. */
async function announceUpdate(window: BrowserWindow): Promise<void> {
	const update = await findUpdate(app.getVersion());
	if (!update || window.isDestroyed()) return;
	const announcedFile = join(app.getPath('userData'), 'announced-version.txt');
	if (await readFile(announcedFile, 'utf8').catch(() => '') === update.version) return;

	const {updateAvailable, updateDetail, download, later} = await pageTexts(window);
	if (window.isDestroyed()) return;
	const {response} = await dialog.showMessageBox(window, {
		type: 'info',
		message: updateAvailable.replace('{version}', update.version),
		detail: updateDetail,
		buttons: [download, later],
		defaultId: 0,
		cancelId: 1,
		noLink: true,
	});
	if (response === 0) await shell.openExternal(update.page);
	await writeFile(announcedFile, update.version).catch(() => undefined);
}
