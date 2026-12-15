# CLAUDE.md

Leia **AGENTS.md** inteiro: ele tem todas as regras e preferências deste projeto.

## Regra nº 1 (Ricardo, 15/12/2026): o Pepe sabe tudo do site

Todo módulo, tabela, campo de controle, tela ou recurso novo é ensinado ao Pepe (site e Telegram, é o mesmo robô)
no MESMO commit: `js/pepe-telas.js`, a ajuda em `js/ajuda-robo.js`, busca/relatório quando houver dados, e
`docs/pepe-catalogo.json`. O teste `node tests/pepe-catalogo.test.mjs` falha enquanto faltar. Detalhes no topo do
AGENTS.md.
