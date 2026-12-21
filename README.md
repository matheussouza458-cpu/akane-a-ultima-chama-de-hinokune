# Akane: A Última Chama de Hinokuni — Launcher

Launcher para Windows com atualização automática do jogo, hospedada no GitHub Releases
deste repositório: https://github.com/matheussouza458-cpu/akane-a-ultima-chama-de-hinokune

## Como funciona

- O launcher lê a versão instalada e confere o manifesto em
  `releases/latest/download/version.json`.
- Se houver versão nova, baixa o `jogo-<versão>.zip` da release, confere o sha256,
  extrai e troca os arquivos preservando `saves/` e `config/`.
- Sem internet, dá para jogar offline com a versão instalada.

## Publicar uma versão nova do jogo

1. Gere `jogo-<versão>.zip` com o jogo na raiz (`index.html`, `assets/`, `version.json`).
2. Atualize `version.json` (versão, `packageUrl` da nova tag e `sha256` do zip).
3. Crie uma release nova (tag `v<versão>`) e anexe o zip + o `version.json`.
   Quem já tem o launcher recebe a atualização sozinho.

## Gerar o instalador (.exe)

- Pelo GitHub: aba **Actions → Build instalador Windows → Run workflow**
  (baixa o pacote do jogo da release v1.0.0, compila no Windows e entrega o
  instalador como artifact `Akane-Setup`).
- Ou num Windows local: `npm install` e `npm run dist` (gera `dist/Akane-Setup-1.0.0.exe`).

Sem assinatura de código, o Windows mostra o aviso azul do SmartScreen na primeira
abertura: **Mais informações → Executar assim mesmo**.
