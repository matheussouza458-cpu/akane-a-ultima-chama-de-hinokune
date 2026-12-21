// Processo principal do launcher (Electron).
// Janela com visual do jogo, confere atualização ao abrir, baixa com
// progresso e o botão Jogar abre o jogo já atualizado numa janela própria.
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const updater = require('./core/updater');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
// Jogo instalado ao lado do launcher (pasta "jogo"), fora do pacote do app
// para poder ser substituído nas atualizações.
const gameDir = app.isPackaged
  ? path.join(path.dirname(process.execPath), 'jogo')
  : path.join(__dirname, 'jogo');

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 960, height: 600, resizable: false, autoHideMenuBar: true,
    title: 'Akane: A Última Chama de Hinokuni',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

ipcMain.handle('launcher:status', async () => {
  const installed = updater.readInstalledVersion(gameDir);
  try {
    const r = await updater.checkForUpdate(config.manifestUrl, gameDir);
    return { installed, latest: r.latest, updateAvailable: r.updateAvailable,
             notes: r.manifest.notes || '', manifest: r.manifest };
  } catch (e) {
    return { installed, latest: null, updateAvailable: false, error: String(e.message || e) };
  }
});

ipcMain.handle('launcher:update', async (_e, manifest) => {
  await updater.applyUpdate(manifest, gameDir, p => win.webContents.send('launcher:progress', p));
  return { version: updater.readInstalledVersion(gameDir) };
});

ipcMain.handle('launcher:play', async () => {
  const index = path.join(gameDir, 'index.html');
  if (!fs.existsSync(index)) throw new Error('Jogo não instalado ainda.');
  const game = new BrowserWindow({ width: 1280, height: 720, autoHideMenuBar: true,
    title: 'Akane: A Última Chama de Hinokuni' });
  game.loadFile(index);
  return true;
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
