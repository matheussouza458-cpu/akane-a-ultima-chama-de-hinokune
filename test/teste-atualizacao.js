// Teste local do fluxo completo, sem servidor público:
// instala "jogo v1.0.0" com save, sobe servidor local com manifesto v1.1.0
// + pacote .zip, e verifica: detecta -> baixa -> atualiza -> save preservado.
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const updater = require('../core/updater');

const root = fs.mkdtempSync(path.join(require('os').tmpdir(), 'akane-launcher-test-'));
const gameDir = path.join(root, 'jogo');
const serverDir = path.join(root, 'servidor');
fs.mkdirSync(path.join(gameDir, 'saves'), { recursive: true });
fs.mkdirSync(serverDir, { recursive: true });

// instalação antiga v1.0.0 com save do jogador
fs.writeFileSync(path.join(gameDir, 'index.html'), '<h1>JOGO v1.0.0</h1>');
fs.writeFileSync(path.join(gameDir, 'version.json'), JSON.stringify({ version: '1.0.0' }));
fs.writeFileSync(path.join(gameDir, 'saves', 'save.json'), JSON.stringify({ progresso: 'capitulo-3' }));

// pacote novo v1.1.0 (tenta sobrescrever o save — o launcher deve preservar o do jogador)
const pkgDir = path.join(root, 'pacote');
fs.mkdirSync(path.join(pkgDir, 'saves'), { recursive: true });
fs.writeFileSync(path.join(pkgDir, 'index.html'), '<h1>JOGO v1.1.0 — andar passarela da Yukina</h1>');
fs.writeFileSync(path.join(pkgDir, 'saves', 'save.json'), JSON.stringify({ progresso: 'zerado' }));
const zipFile = path.join(serverDir, 'jogo-1.1.0.zip');
execFileSync('python3', ['-c',
  `import zipfile,os; z=zipfile.ZipFile('${zipFile}','w'); ` +
  `[z.write(os.path.join(r,f), os.path.relpath(os.path.join(r,f),'${pkgDir}')) ` +
  `for r,_,fs in os.walk('${pkgDir}') for f in fs]; z.close()`]);
const sha = crypto.createHash('sha256').update(fs.readFileSync(zipFile)).digest('hex');

const server = http.createServer((req, res) => {
  if (req.url === '/version.json') {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({
      version: '1.1.0',
      packageUrl: `http://127.0.0.1:${server.address().port}/jogo-1.1.0.zip`,
      sha256: sha,
      notes: 'Andar passarela da Yukina + correções'
    }));
  } else if (req.url === '/jogo-1.1.0.zip') {
    const data = fs.readFileSync(zipFile);
    res.setHeader('content-length', data.length);
    res.end(data);
  } else { res.statusCode = 404; res.end(); }
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const manifestUrl = `http://127.0.0.1:${server.address().port}/version.json`;
  const log = [];
  const check = await updater.checkForUpdate(manifestUrl, gameDir);
  log.push(`instalada=${check.installed} ultima=${check.latest} atualizacao=${check.updateAvailable}`);
  if (!check.updateAvailable) throw new Error('não detectou atualização');

  const stages = [];
  await updater.applyUpdate(check.manifest, gameDir, p => stages.push(p.stage + (p.total ? ` ${p.got}/${p.total}` : '')));
  log.push('etapas: ' + stages.join(' -> '));

  const index = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  const save = JSON.parse(fs.readFileSync(path.join(gameDir, 'saves', 'save.json'), 'utf8'));
  const version = updater.readInstalledVersion(gameDir);
  log.push(`index novo: ${index.includes('v1.1.0')}`);
  log.push(`save preservado: ${save.progresso === 'capitulo-3'} (${save.progresso})`);
  log.push(`versao gravada: ${version}`);

  const again = await updater.checkForUpdate(manifestUrl, gameDir);
  log.push(`segunda conferencia sem atualizacao pendente: ${!again.updateAvailable}`);

  server.close();
  fs.rmSync(root, { recursive: true, force: true });
  console.log(log.join('\n'));
  console.log('TESTE OK');
})().catch(e => { console.error('TESTE FALHOU:', e); process.exit(1); });
