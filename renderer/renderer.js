const $ = id => document.getElementById(id);
let manifest = null;

async function init() {
  const s = await window.launcher.status();
  $('versao').textContent = 'Versão instalada: ' + s.installed;
  if (s.error) {
    $('estado').textContent = 'Sem conexão com o servidor de atualização — dá pra jogar offline.';
    $('jogar').disabled = s.installed === '0.0.0';
    return;
  }
  if (s.updateAvailable) {
    manifest = s.manifest;
    $('estado').textContent = 'Nova versão disponível: ' + s.latest;
    $('notas').textContent = s.notes;
    $('atualizar').hidden = false;
  } else {
    $('estado').textContent = 'Jogo atualizado ✔';
    $('preenchimento').style.width = '100%';
  }
  $('jogar').disabled = s.installed === '0.0.0';
}

window.launcher.onProgress(p => {
  if (p.stage === 'baixando') {
    const pct = p.total ? Math.round(p.got / p.total * 100) : 0;
    $('preenchimento').style.width = pct + '%';
    $('estado').textContent = 'Baixando atualização… ' + pct + '%';
  } else if (p.stage === 'extraindo') {
    $('estado').textContent = 'Instalando atualização…';
  } else if (p.stage === 'pronto') {
    $('preenchimento').style.width = '100%';
    $('estado').textContent = 'Atualizado para a versão ' + p.version + ' ✔';
  }
});

$('atualizar').onclick = async () => {
  $('atualizar').disabled = true; $('jogar').disabled = true;
  try {
    const r = await window.launcher.update(manifest);
    $('versao').textContent = 'Versão instalada: ' + r.version;
    $('atualizar').hidden = true;
  } catch (e) {
    $('estado').textContent = 'Falhou: ' + e.message + ' (instalação antiga intacta)';
    $('atualizar').disabled = false;
  }
  $('jogar').disabled = false;
};

$('jogar').onclick = () => window.launcher.play();
init();
