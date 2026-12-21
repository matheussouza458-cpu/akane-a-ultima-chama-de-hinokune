// Núcleo de atualização do launcher — Node puro, sem dependências obrigatórias.
// Fluxo: lê versão instalada -> busca version.json -> se houver versão maior,
// baixa o .zip com progresso -> extrai numa pasta temporária -> troca os
// arquivos do jogo preservando saves/ e config/ -> grava a nova versão.
// Se algo falhar no meio, a instalação antiga continua intacta (troca atômica
// por renomeação de pastas, com rollback).
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const PRESERVE = ['saves', 'config']; // nunca sobrescrever

function compareVersions(a, b) {
  const pa = String(a).split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function readInstalledVersion(gameDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(gameDir, 'version.json'), 'utf8')).version;
  } catch { return '0.0.0'; }
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    lib.get(url, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(fetchJson(new URL(res.headers.location, url).href));
      }
      if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode + ' em ' + url));
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

function download(url, dest, onProgress) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    lib.get(url, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(download(new URL(res.headers.location, url).href, dest, onProgress));
      }
      if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode + ' em ' + url));
      const total = parseInt(res.headers['content-length'] || '0', 10);
      let got = 0;
      const out = fs.createWriteStream(dest);
      res.on('data', c => { got += c.length; if (onProgress) onProgress(got, total); });
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(got)));
      out.on('error', reject);
    }).on('error', reject);
  });
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function extractZip(zipFile, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  try { // caminho do app empacotado (dependência do Electron)
    const AdmZip = require('adm-zip');
    new AdmZip(zipFile).extractAllTo(destDir, true);
    return;
  } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  // fallback para teste/dev: unzip do sistema (Linux/macOS) ou PowerShell (Windows)
  if (process.platform === 'win32') {
    execFileSync('powershell', ['-NoProfile', '-Command',
      `Expand-Archive -LiteralPath '${zipFile}' -DestinationPath '${destDir}' -Force`]);
  } else {
    execFileSync('unzip', ['-o', '-q', zipFile, '-d', destDir]);
  }
}

// manifest: { version, packageUrl, sha256?, notes? }
async function checkForUpdate(manifestUrl, gameDir) {
  const manifest = await fetchJson(manifestUrl);
  const installed = readInstalledVersion(gameDir);
  return { installed, latest: manifest.version, manifest,
           updateAvailable: compareVersions(manifest.version, installed) > 0 };
}

async function applyUpdate(manifest, gameDir, onProgress) {
  const tmpRoot = gameDir + '.update-tmp';
  const zipFile = path.join(tmpRoot, 'pacote.zip');
  const staging = path.join(tmpRoot, 'novo');
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  try {
    if (onProgress) onProgress({ stage: 'baixando', got: 0, total: 0 });
    await download(manifest.packageUrl, zipFile,
      (got, total) => onProgress && onProgress({ stage: 'baixando', got, total }));
    if (manifest.sha256 && sha256(zipFile) !== manifest.sha256.toLowerCase()) {
      throw new Error('Checksum do pacote não confere — download corrompido, nada foi alterado.');
    }
    if (onProgress) onProgress({ stage: 'extraindo' });
    extractZip(zipFile, staging);
    if (!fs.existsSync(path.join(staging, 'index.html'))) {
      throw new Error('Pacote inválido: index.html não encontrado.');
    }
    // preserva saves/config da instalação atual
    for (const name of PRESERVE) {
      const cur = path.join(gameDir, name);
      if (fs.existsSync(cur)) {
        fs.rmSync(path.join(staging, name), { recursive: true, force: true });
        fs.cpSync(cur, path.join(staging, name), { recursive: true });
      }
    }
    fs.writeFileSync(path.join(staging, 'version.json'),
      JSON.stringify({ version: manifest.version }, null, 2));
    // troca atômica com rollback
    const backup = gameDir + '.backup';
    fs.rmSync(backup, { recursive: true, force: true });
    if (fs.existsSync(gameDir)) fs.renameSync(gameDir, backup);
    try {
      fs.renameSync(staging, gameDir);
    } catch (e) {
      if (fs.existsSync(backup)) fs.renameSync(backup, gameDir);
      throw e;
    }
    fs.rmSync(backup, { recursive: true, force: true });
    if (onProgress) onProgress({ stage: 'pronto', version: manifest.version });
    return { version: manifest.version };
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

module.exports = { compareVersions, readInstalledVersion, checkForUpdate, applyUpdate, PRESERVE };
