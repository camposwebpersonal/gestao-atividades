# REGRA Nº 1: O PEPE SABE TUDO DO SITE (Ricardo, 15/12/2026, prioridade máxima)

> "Esse Pepe tem que saber de tudo tudo tudo do site, inclusive coisas novas que forem implantadas. Tudo no site,
> principalmente o Pepe, tem que ser implacável, produtivo, eficiente, ágil, inteligente, 200% eficiente e proativo."

- **Todo módulo, tabela, campo de controle (`extra_fields.controle_*`), tela, página ou recurso novo é ensinado ao
  Pepe no MESMO commit**, nos dois lados (é o mesmo robô):
  1. `js/pepe-telas.js`: uma linha para a tela nova (onde fica, o que faz, o que pedir). O Pepe do Telegram responde
     "onde fica…/como uso…" por ela (`supabase/functions/telegram-bot/telas.ts`).
  2. `js/ajuda-robo.js`: a ajuda completa com o mesmo `id`, botão que leva até a tela e `pode` (só aparece para quem
     tem acesso).
  3. Se tem dados: entram na busca (`pms_busca_geral`) e, se a pessoa vai pedir lista ou PDF, o relatório existe no
     Pepe do site (`js/ajuda-relatorio.js` ou `js/pepe-bot.js`) e no do Telegram (`relatorio.ts`), com o mesmo PDF do
     site sempre que der (`site.ts`/`tools/bot-pdf-site.mjs`).
  4. `docs/pepe-catalogo.json`: registre o que entrou e como o Pepe cobre.
- `node tests/pepe-catalogo.test.mjs` **falha** quando existe no site algo que o catálogo do Pepe não cobre
  (módulos, tabelas, controles, páginas, telas, destinos de secretaria e todo arquivo `js/*.js`). Nunca "conserte"
  o teste marcando como interno algo que a pessoa usa: ensine ao Pepe. `--listar` mostra o que o site tem hoje.
- Tabela que só existe no banco (criada fora das migrações) vai em `so_no_banco` e `banco` do catálogo; ao mexer no
  banco, confira a lista de tabelas públicas contra o catálogo.

# Preferências do usuário para este projeto

- SEMPRE fazer commit e push (`git push`) de qualquer alteração diretamente para o
  branch `main` no GitHub assim que a mudança for concluída, SEM perguntar ao
  usuário se deve publicar. O usuário quer tudo publicado automaticamente e
  imediatamente, sempre.
- Não perguntar "quer testar local antes ou publicar direto?" — a resposta é
  sempre publicar direto.
- Autenticação verificada neste ambiente: GitHub CLI (`gh`) com a conta
  `camposwebpersonal`, credencial no chaveiro e `gh auth setup-git` configurado.
  Priorizar essa conexão para `git push origin main`. Em novo ambiente, verificar
  `gh auth status` antes de presumir que existe autenticação.
- Nunca imprimir, copiar para o repositório ou incluir em commits credenciais.
  Configurações locais de autenticação não devem ser versionadas.
- Se a credencial expirar ou for revogada, informar o impedimento de autenticação;
  nunca afirmar que publicou sem confirmação de sucesso do GitHub.

## Preparação do ambiente e continuidade

- O usuário prefere que o agente instale e configure as ferramentas necessárias
  aos ajustes solicitados e aproveite conexões já autorizadas, sem pedir novamente
  confirmação para etapas rotineiras dentro desse escopo.
- Antecipar verificações de acesso ao GitHub e ao Supabase. Quando login, MFA ou
  consentimento pessoal forem exigidos pelo provedor, iniciar o fluxo e solicitar
  apenas a etapa que depende do usuário. Não afirmar conexão sem verificá-la.
- Projeto Supabase usado pelo site: `xwlmpxypjheuhbxyfplo`.
- Supabase CLI instalado em `~/.local/bin/supabase`; login e vínculo deste
  checkout verificados em 2026-09-30. O vínculo fica em `supabase/.temp/`,
  ignorado pelo Git. Reutilizar o login salvo; confirmar acesso com
  `supabase projects list` quando necessário, sem registrar tokens aqui.
- Esta preferência não autoriza exclusão de dados, gastos ou mudanças sem relação
  com a tarefa solicitada.
- Este arquivo preserva as preferências para sessões que leiam o repositório;
  credenciais podem expirar e precisam ser verificadas novamente quando necessário.

## NEUROARQUITETURA em tudo (regra permanente do usuário, 23/11/2026)

- Toda tela, relatório, PDF, cartaz e arte deste e de qualquer projeto do usuário segue o guia `docs/NEURO-UX.md`:
  ambiente acolhedor (saudação, situação explicada em frase humana), hierarquia situação → números → ações → detalhes,
  cores com intenção (azul/verde calmos; âmbar atenção; vermelho só para problema real; zero nunca vermelho),
  conforto cognitivo (nada repetido, zeros discretos, revelação progressiva), biofilia suave (tons de água/folha),
  microinterações curtas que respeitam `prefers-reduced-motion`, "portas" claras para cada tarefa e celebração quando
  está tudo em dia. Super intuitivo e fácil de usar, com experiência emocional positiva.
- NUNCA um número/texto pode sair do seu card em nenhuma largura: container queries (`cqi`) + encaixe por JS com
  `ResizeObserver` + valor completo no `title`; teste varrendo 360→1920 px (ver `tests/contas-neuro.browser.cjs`).
- PDFs também: usar `window.ccnPdf` (js/contas-pdf-neuro.js) — cabeçalho compacto, situação em frase, fichas que
  encolhem a letra até caber, barra do pago, rodapé "Página X de Y". Controle de Contas já tem TODAS as abas e os 3 PDFs
  neste padrão (`tests/contas-abas-neuro.browser.cjs`); próximas telas seguem o mesmo modelo.
- ⭐ PADRÃO-OURO aprovado pelo usuário (23/11/2026, 21h): a "Casa Lilás" da Secretaria da Mulher (`js/mulher-home.js` +
  `css/mulher-home.css`) é EXATAMENTE a essência de neuroarquitetura que ele quer. Todo pedido de layout inovador /
  "me surpreenda" deve ficar nesse nível OU SUPERIOR, sempre — checklist em `docs/NEURO-UX.md` (seção PADRÃO-OURO).
- Primeira tela feita assim: Controle de Contas › Visão geral (23/11/2026). Próximas telas devem seguir o mesmo padrão.
- Regra reforçada pelo usuário (23/11/2026, 18h): neuroarquitetura, layout intuitivo, fácil e agradável de usar em TUDO
  (sites, sistemas, telas, PDFs, projetos, cartazes, artes). Botões sempre organizados e compactos; compactar de forma
  INTELIGENTE quando há muitos itens (pílulas de uma linha + busca + "＋N" em vez de parede de botões).
- Controle de Contas › Lançamentos: seletor de locais compacto (`_ccLocaisCompactos`: bolinha verde/âmbar/cinza, contador
  de pendências, filtro, ＋N locais — 23 no computador, 11 no celular); botão 📄 PDF do topo SEMPRE gera o relatório da aba
  ativa (`ccPdfDaAba`: geral, lançamentos, vencimentos `ccVencimentosPdf`, relatório, cadastro).

## UNIVERSO SERTÂNIA — cada secretaria é um mundo (regra do usuário, 23/11/2026, 22h)

- Pedido: "quero me sentir bem e maravilhado no site TODO, como na Secretaria da Mulher; cada parte com identidade
  própria; nada de cards genéricos repetitivos". `js/universo.js` + `css/universo.css` (padrão-ouro: Casa Lilás).
- MUNDOS (`MUNDOS` em universo.js, `window.universoMundo(nome)`): Agricultura = 🌾 Roça Viva (sol + broto), Saúde = 🩺 Casa
  do Cuidado (coração + ECG), Educação = 📚 Jardim do Saber, Infraestrutura = 🏗️ Canteiro da Cidade, Serviços públicos =
  💡 Cidade Cuidada, Defesa Civil = 🛡️ Base de Proteção (radar), Ação Social = 🤝 Abraço Social, Cultura = 🎭 Palco da
  Cultura, Meio Ambiente = 🌳 Mata Viva, Finanças = 💰 Cofre Transparente, Desenvolvimento = 📈 Mercado em Movimento,
  Administração = 🏛️ Coração da Gestão, Gabinete = ⭐, Transportes = 🚌 Estrada Viva, Comunicação = 📣 Voz da Cidade,
  Segurança = 🚔 Guarda Cidadã, CEDOCA = 🎈 Ninho de Sonhos, Esporte = ⚽ Arena; demais = 🏙️ Praça de Sertânia. Cada um
  tem paleta (--uv-a texto profundo, --uv-b destaque, aurora g1–g3, fundos, 4 tons de ladrilho), ilustração SVG viva e frase.
- Página de UMA secretaria (Controle de Demandas com secretaria escolhida) = `renderUniversoHome` (gancho em
  `renderDemandas`, depois da Casa Lilás): saudação + frase calculada (atrasados / prazos da semana / em andamento / tudo
  em dia ✨), gestos (＋ Novo lançamento → escolher o espaço; 📷 Registro de campo com a secretaria já marcada; ⏰
  atrasados ou 🧭 Espaços), busca instantânea dos lançamentos, pulso, "⏰ Precisa de atenção" (prazos), "🕊️ Últimos
  lançamentos", mosaico de espaços (ícone pelo nome do grupo: 💧 pipa, 🚰 saneamento, 🚜 máquinas, 💡 iluminação, 🏫
  escola…) e "▦ Ver em grade (modo clássico)". A visão "todas as secretarias" continua a grade.
- Visão geral = "Praça de Sertânia" (`universoDecorarHome`, chamado no fim do renderModulos): céu da HORA DO DIA
  (manhã, dia, pôr do sol, noite estrelada), saudação, pulso da cidade; cartões das secretarias com cor, emoji, nome do
  mundo, alerta de atrasados e a ilustração ao fundo. Escolha de áreas da secretaria (`universoDecorarWorkspace`), tela do
  grupo (`universoMundoGrupo`: selo "🌾 Roça Viva · SECRETARIA…" + ícone do espaço no título + botão Criar na cor do mundo)
  e módulos (`universoMundoModulo`, também pela rota #module/) recebem a aurora do mundo em `#content[data-mundo]`; telas
  sem mundo (contatos, usuários…) limpam sozinhas. Menu lateral: emoji do mundo via CSS (`data-emoji`, fora do texto).
- Tela nova de secretaria/módulo: chamar `universoMundo(nome)` e usar as variáveis --uv-*; nunca cards genéricos.
  Teste: `tests/universo.browser.cjs` (390 e 1366).

## BLOCOS personalizáveis em cada página (regra do usuário, 24/11/2026)

- "Cada coisa é um módulo e eu escolho o que aparece em cada local de lançamento." `js/blocos.js`: `uvBlocos(chave)` →
  ordem + ligados; chaves `sec:<id da secretaria>`, `praca` (Visão geral) e `grp:<id do grupo>`. Gravado para TODOS em
  `app_settings` id `blocos` ({paginas:{chave:{ordem,on,off}}}); só administrador grava (RLS) e vê o botão 🎛️.
- PADRÃO DO SITE: Saudação ("Bom dia"/céu), "Precisa de atenção" e "Últimos lançamentos" DESLIGADOS em todas as páginas;
  no lugar da saudação fica uma FAIXA FINA de identidade (emoji + secretaria + "⏰ N atrasados"/"tudo em dia ✨" + 🎛️) e os
  atalhos viram pílulas. A Casa Lilás (Secretaria da Mulher) NÃO usa blocos: fica exatamente como está.
- Blocos: secretaria = Saudação, Atalhos, Busca, Números, Precisa de atenção, Últimos, Espaços (sempre), Rodapé (com ▲▼
  para ordem); Visão geral = Saudação/céu, Números, Atalho de campo, Mapa, Secretarias (sempre); tela do grupo (⚙️ Mais ›
  🎛️ Personalizar esta tela) = Selo do mundo, Painel do pipa (só se existir), Fichas de resumo, Barra "Selecionar todos"
  (`#content[data-uv-off~=…]`). Atalhos do painel: 🎯 Modo foco, 🌈 Tudo à vista, ↺ Padrão do site, 🏛️ Usar em todas as
  secretarias. Painel = gaveta lateral (folha de baixo no celular) com PRÉVIA AO VIVO: a página muda a cada toque.
  Com "Precisa de atenção" desligado, o atalho "⏰ N atrasados" abre a lista numa janela (`universoAtrasados`).
  Teste: `tests/universo.browser.cjs` (390 e 1366).

## OPERAÇÃO CARRO PIPA (Defesa Civil) — PAs ativos importados (25/11/2026)

- Grupo `d7e9bad1-d21e-432a-9ec2-f9fa9ec5b10d` (DEFESA CIVIL). Importados 96 pontos de abastecimento da planilha
  "SERTÂNIA – PA ATIVOS – PARA COMPDEC": descrição = nome do PA (rótulo "PONTO DE ABASTECIMENTO (PA)" em field_labels),
  campos novos SEQ., APONTADOR, QTD. BENEFICIÁRIOS (soma 2.102) e Nº DO CARTÃO (texto, 13 dígitos), e
  `extra_fields.geo_location` com a latitude/longitude da planilha (source 'planilha') → todos no Mapa geral e no mapa
  dentro do grupo (`map_inline`, pino 💧); `default_external_geolocation` liga o 📍 em cada lançamento. Feito sem WhatsApp;
  reimportar não duplica (confere o Nº DO CARTÃO).

## Conclusão "na mesma tela" (regra do usuário, 23/11/2026)

- Grupo com Controle de Conclusão escolhe onde ficam os concluídos: aba Concluídos (padrão) ou "📍 na mesma tela"
  (`extra_fields.conclusao_modo = 'mesma_tela'`, `window.groupDoneInline`). No modo mesma tela o concluído fica na MESMA
  posição, com fundo verde-claro e selo "✅ Concluído" no canto; resumo "X de Y concluídos". Atalho no ⚙️ Mais e opção em
  Editar grupo. Exemplo pedido: EXPOCOSE 52. CSS em `css/neuro-groups.css`; teste `tests/conclusao-mesma-tela.browser.cjs`.

## Link provisório de conferência (regra do usuário, 23/11/2026)

- Todo grupo: ⚙️ Mais › 🔗 Link de conferência (`js/link-conferencia.js`). Modo "✏️ Editar e conferir" (padrão) ou
  "👁 Só visualizar". Página pública `conferir.html?t=TOKEN` (`js/conferir.js`, sem login): pede o nome, ✏️ Corrigir,
  "CONFERIDO" por lançamento (salvou conferido = travado), "CONFERIR TODOS" + "💾 Salvar" com caixa de confirmação.
  Todos conferidos → link expira e o grupo ganha "✓ Grupo conferido". Link novo encerra o anterior e zera a conferência.
- Selo "✓ Conferido" no canto superior direito de cada lançamento conferido (`is-conferido`), faixa "Conferência em
  andamento · X de Y" e campo "Conferência: Conferido em dd/mm/aaaa por Fulano" no PDF (`controlFields`).
- Banco (migração 20261123190000): tabela `share_links` (RLS só leitura para logados com acesso ao grupo); o visitante
  usa só `pms_share_open/save/conferir_todos` (security definer, validam o token de 32 caracteres e o grupo, sem
  WhatsApp, autor gravado como "Nome · link de conferência" via `pms.actor_name`). Criar/encerrar: `pms_share_create`,
  `pms_share_revoke` (logado). Testes: `tests/conferir.browser.cjs` e `tests/link-conferencia.browser.cjs`.
- v2 (migração 20261124000000, pedido de 23/11/2026 20h): link também para UM lançamento (botão 🔗 ao lado do ✏️ em
  cada item/subitem → `openConferenciaLink(grupo,'item'|'sub',id)`; o link alcança o item + subitens / o subitem +
  descendentes, `pms_share_escopo`) e para a FICHA DA MULHER (`alvo_tipo 'mulher'`, somente leitura). Validade opcional
  (Sem prazo, 1 h, 2 h, 6 h, 1 dia, 2 dias, 7 dias, 30 dias → `expires_at`) e PIN de 4 números OPCIONAL, DESLIGADO por
  padrão (`linkOpcoesHtml`/`linkOpcoesLer` em js/link-conferencia.js; hash bcrypt em `pin_hash`; 8 erros bloqueiam o
  link — `pms_share_barreira`). conferir.html e mulher.html pedem o PIN e mostram "válido até…"; vencido/bloqueado
  explicam em frase. Um link aberto por alvo de conferência (o novo encerra o anterior e zera só aquele escopo).

## Secretaria da Mulher (regra do usuário, 23/11/2026)

- Espaço próprio (`js/secretaria-mulher.js` + `css/secretaria-mulher.css`, tema lilás acolhedor), abas 👩 Mulheres
  cadastradas · 🗺️ Levantamento da rede. Grupo MULHERES CADASTRADAS (`mulher_cadastro:1`; deixou de ser o grupo de entrada
  do Registro de Campo) = fichas; ocorrências = subitens da ficha (linha do tempo). Ficha em 4 passos (Identificação,
  Contato e endereço, Vida e família, Situação e rede de proteção) com pílulas, campos condicionais e nomes legíveis.
- PÁGINA DE ENTRADA "CASA LILÁS" (`js/mulher-home.js` + `css/mulher-home.css`): ao abrir a SECRETARIA DA MULHER (casa do
  grupo `mulher_cadastro`) o site NÃO mostra a grade genérica de grupos (pedido do usuário: layout totalmente diferente e
  inovador). Aurora lilás/pêssego/menta, flor que "respira", saudação + frase de cuidado, gestos grandes (🤗 Acolher uma
  mulher, 🕊️ Registrar ocorrência com escolha rápida da mulher, 📖 Todas as fichas), busca instantânea de fichas,
  "pulso do cuidado", agenda de retornos (atrasado em âmbar), últimas ocorrências, mosaico dos espaços (cada grupo com
  ícone/cor/frase), rede de apoio com telefones do último levantamento (toque para ligar) + 180 e 190. "▦ Ver em grade
  (modo clássico)" mostra a grade antiga com "💜 Voltar…". Gancho em `renderDemandas` (`mulherHomeFor`).
  Teste: `tests/mulher-home.browser.cjs` (390 e 1366).
- Ficha: "🔗 Criar link" e "📄 PDF com QR" abrem a escolha de validade + PIN opcional (desligado por padrão) e listam os
  links abertos da ficha com "⛔ Encerrar"; o QR do PDF usa o link criado (rodapé informa "QR válido até…/sem prazo").
- PDF da ficha com QR no CABEÇALHO e no RODAPÉ (`js/vendor/qrcode.js`, qrcode-generator MIT) → `mulher.html?t=<mulher_token>`
  somente leitura (ficha + todas as ocorrências) via `pms_mulher_publica` (migração 20261123210000). O usuário escolheu
  "público por link" (sem PIN) em 23/11/2026; token aleatório de 32 caracteres, aviso LGPD no PDF e na página.
- Grupo LEVANTAMENTO DA REDE DE ENFRENTAMENTO (`mulher-levantamento-rede`, `mulher_levantamento:1`): formulário do PDF
  "Levantamento da Rede de Enfrentamento e Atendimento à Mulher" (I município, II OMPM, III–VIII redes com equipamentos
  ilimitados; "Existe? NÃO" recolhe o resto). Dados em `extra_fields.levantamento` (interno) + resumos legíveis; PDF igual.
  Teste: `tests/secretaria-mulher.browser.cjs` (390 e 1366).
- ATENDIMENTOS da Secretaria da Mulher (pedido da Micheline, 13/12/2026, `js/mulher-atendimentos.js`): no grupo
  ATENDIMENTOS (nome "ATENDIMENTOS" na secretaria da casa do `mulher_cadastro`, ou `extra_fields.mulher_atendimento:1`)
  o 1º campo do novo lançamento é a lista buscável das mulheres de MULHERES CADASTRADAS (nome em qualquer ordem e sem
  acento, CPF só números ou pedaço, nascimento 10/05/1990, 10/05 ou 1990). "＋ Cadastrar nova mulher" na própria lista
  pede nome, nascimento, CPF e telefone, avisa ficha repetida (mesmo CPF ou mesmo nome + nascimento) e cria a ficha em
  MULHERES CADASTRADAS (com `mulher_token`). O atendimento guarda só a ligação `extra_fields._mulher_id` (o "_" esconde
  de cards/colunas/PDFs) e o nome dela como título; a ficha NUNCA é copiada para Atendimentos. A ficha mostra
  "🗣️ Atendimentos" ligados a ela. Ganchos: `mulherAtendDecorar` (openItemModal) e `mulherAtendAntesSalvar` (saveItem).
  Teste: `tests/mulher-atendimentos.browser.cjs` (390 e 1366).

## 🚐 Veículo da Secretaria da Mulher · diário de bordo (Ricardo, 23/12/2026)

- Pedido: "layout exclusivo e diferenciado e não esse genérico com itens e subitens. Me surpreenda". O grupo VEÍCULO SECMULHER
  (`extra_fields.veiculo_mulher = 1`, ou o nome) abre `window.renderVeiculoMulher` (js/veiculo-mulher.js + css/veiculo-mulher.css,
  gancho em openActivity logo depois da Sala Lilás). Aurora lilás → verde-água, carro andando na estrada (reduced-motion para),
  placa Mercosul e modelo lidos do grupo da Frota "VEÍCULO DA MULHER" (se o login vê), hodômetro com o último km, 3 portas
  (🏠 Registrar visita domiciliar · 🛣️ viagem · 🤝 cedência), abas Tudo/Visitas/Viagens/Cedência com contagem, 📅 Período
  (mês/ano), busca, pulso (saídas, km rodados, sem km final) e cards com a FOLHINHA DA DATA na frente + km rodado
  (final − inicial). Rodapé: documento do veículo e "modo clássico" (uma vez: `vmClassico`, depois volta ao diário).
- Campos (uma fonte só, `js/veiculo-mulher-dados.js`, usada pelo site, pelo PDF e pelo Telegram): Visitas = data, nome, endereço,
  ponto de referência, contato telefônico, quem fez a visita (múltipla: Psicóloga, Advogada, Assistente social, Coordenadora de
  enfrentamento, Secretária), observação situacional, encaminhamento, motorista, km inicial/final. Viagens = data, destino,
  finalidade, quem está utilizando, motorista, contato, CNH, km. Cedência = data, solicitante, local de destino, finalidade,
  motorista, CNH, km. km inicial já vem com o último km final; motorista conhecido completa CNH e contato; km final menor
  que o inicial não salva. Anexo (PDF/foto) em cada saída (`subitem`).
- Dados: cada saída é um SUBITEM do item da sua seção (VISITAS DOMICILIARES / VIAGENS / CEDÊNCIA, `_vm_secao`; criado se faltar),
  `extra_fields._vm_tipo` + os campos pelo nome + `KM rodados`. Permissão = a do grupo (RLS de subitems); apagar vai para a lixeira.
- PDF (`js/veiculo-mulher-pdf.js`, no pacote do bot): timbre, "Filtros aplicados" no topo, frase da situação, uma tabela por tipo,
  aviso de sigilo nas visitas. PEPE: tela `veiculomulher` (pepe-telas + ajuda-robo), frase "visitas domiciliares do veículo da
  mulher", "viagens da secmulher de dezembro em pdf" → `pedeVeiculo` (periodo.ts) → `veiculo.ts`/`veiculoMulher` no Telegram e no
  site (intenção `veiculo`), só para login ligado com o grupo no acesso. Testes: `tests/veiculo-mulher.browser.cjs` (360, 390,
  1366) e `tests/telegram-veiculo.test.mjs`.
- Bairro ou distrito obrigatório em toda saída (`Bairro / localidade`, o mesmo campo das fichas), resumo e tabelas por bairro no PDF.
  Viagem pode nascer de um evento das Ações e eventos (`_vm_evento_id`, `vmViagemDoEvento`), mostrando de qual evento veio.
- Visitas ↔ ficha da mulher (`_mulher_id`): a ficha mostra as visitas e a próxima (`vmVisitasDaFicha`), a agenda da Casa Lilás
  recebe as próximas e vencidas (`vmAgendaVisitas`), e a próxima visita é obrigatória para quem segue acompanhada.
- 🗺️ Roteiro de visitas da semana (Ricardo, 23/12/2026): `roteiroVisitasVm` (dados) + `gerarRoteiroVisitasPdf` (PDF, no pacote do
  bot). Duas listas de até 10 (zona urbana / zona rural: o campo Zona da ficha manda; sem ele, distrito/sítio/povoado no bairro),
  por bairro, vencidas primeiro, completadas com acompanhadas sem data. Colunas: nome, endereço, contato, nº do processo da
  medida protetiva, data, "Visitada?". Site: botão no painel 📅 Próximas visitas (`vmRoteiro`). Telegram: "roteiro de visitas da
  semana" e toda segunda 7h (cron `roteiro-visitas-mulher` → `telegram-bot?roteiro=1`, uma vez por pessoa por semana em
  `pms_bot_alertas`), só para `whatsapp_recipients.roteiro_visitas` + login ligado com acesso à Mulher (painel 🔔 Avisos ›
  cartão 🗺️ Roteiro semanal).

## 🌺 Ações e eventos com a Secretaria da Mulher de Pernambuco · agenda (Ricardo, 23/12/2026)

- Pedido: o grupo passou a se chamar "SECRETARIA DA MULHER DE PERNAMBUCO - AÇÕES E EVENTOS" (`extra_fields.acoes_eventos_mulher = 1`,
  ou o nome com "mulher de pernambuco" + ações/eventos) e ganhou layout exclusivo ("me surpreenda"): `window.renderAcoesMulher`
  (js/acoes-mulher.js + css/acoes-mulher.css, gancho em openActivity logo depois do Veículo; "modo clássico" uma vez: `aeClassico`).
  Hibisco que floresce (reduced-motion para), frase da situação, destaque do PRÓXIMO evento com contagem regressiva, 🗺️ ver no mapa
  (Google Maps pela busca do local) e 📅 pôr na agenda (.ics com lembrete um dia antes), abas Próximos/Já aconteceram/Todos,
  📅 Período, busca, 📍 Por bairro (pílulas que filtram) e linha do tempo por mês com "ingressos" (folhinha da data + picote).
- Campos (uma fonte só, `js/acoes-mulher-dados.js`, usada pelo site, pelo PDF e pelo Telegram): cada evento é um ITEM do grupo;
  título = description; `extra_fields` Data, Hora, Local, **Bairro / localidade** (obrigatório, regra do Ricardo de 23/12/2026 para toda a
  Secretaria da Mulher: distrito também vale; fora de Sertânia, a cidade, ex.: Recife), Finalidade, Público-alvo, Parceiros
  (texto separado por vírgula; os já usados viram sugestões); observação = "Outras informações". Campos antigos do lançamento
  (Tipo, Documento, Origem…) aparecem em "Outras informações", nada se perde. Anexo (`item`), lixeira e busca seguem valendo.
- 🚐 Ligação com o Veículo (pedido do Ricardo, 23/12/2026): "Adicionar o veículo" no evento chama `window.vmViagemDoEvento`
  (js/veiculo-mulher.js), que abre a viagem no diário de bordo com data, destino, endereço, bairro e finalidade do evento e grava
  `_vm_evento_id`/`_vm_evento_grupo`/`Evento`; motorista, CNH e km ficam para o dia. O evento mostra "🚐 Viagem marcada"
  (`vmViagensDoEvento`, `vmAbrirViagem`) e o card do veículo abre o evento (`vmAbrirEvento`). Campo de bairro = "Bairro / localidade"
  (o mesmo das fichas, da Sala Lilás e do veículo; lê também "Bairro"/"Distrito" antigos).
- PDF (`js/acoes-mulher-pdf.js`, no pacote do bot): timbre, "Filtros aplicados" e "Por bairro" no topo, frase da situação e UMA
  TABELA POR BAIRRO. PEPE: tela `acoesmulher` (pepe-telas + ajuda-robo), frases "próximos eventos da mulher", "ações e eventos da
  mulher em pdf", "agenda da mulher de dezembro" → `pedeAcoes` (periodo.ts) → `acoes.ts`/`acoesMulher` no Telegram e no site
  (intenção `acoes`), só para login ligado com o grupo no acesso. Testes: `tests/acoes-mulher.browser.cjs` (360, 390, 1366) e
  `tests/telegram-acoes.test.mjs`.

## 📍 Bairro ou distrito obrigatório + Cuidado por bairro na Secretaria da Mulher (Ricardo, 23/12/2026)

- Pedido: "todos os lançamentos da Secretaria da Mulher … o bairro é um campo obrigatório; se for distrito, no campo bairro vai o
  distrito" e "no relatório tudo separado direitinho por bairros. Me surpreenda".
- Uma fonte só, sem dependências: `js/mulher-bairros-dados.js` (site, PDF e Telegram). Lista oficial em `LUGARES`: 18 bairros da cidade,
  os 4 distritos do IBGE (Albuquerque Né, Algodões, Henrique Dias, Rio da Barra), povoados (Caroalina, Cruzeiro do Nordeste, Galeão,
  Moderna, Pernambuquinho, Várzea Velha, Waldemar Siqueira), Zona rural e Outro município. `canonBairro` padroniza a grafia ("cohab" →
  "Vila da COHAB", "Distrito de Henrique Dias, Centro" → Henrique Dias, "Sítio X" → Zona rural, cidade de fora → Outro município) e
  aceita lugar novo (fica com letras certinhas). Campo gravado em `extra_fields['Bairro / localidade']` (o mesmo da ficha e da Sala Lilás).
- Campo (`js/mulher-bairros.js` + `css/mulher-bairros.css`): qualquer `<input data-mb>` vira lista com busca agrupada (popup fixo no body,
  teclado ↑↓ Enter Esc) e padroniza ao sair; `data-mb-req` = obrigatório e `window.mbConferir(root)` avisa, marca e põe o foco (abre o passo
  certo da Sala Lilás). Ligado na ficha (t:'bairro'), na ocorrência (quando a ficha ainda não tem bairro: grava na ficha), na Sala Lilás,
  no Veículo e na janela genérica de TODOS os outros grupos da Mulher (`mbDecorarModal` em openItemModal; `mbAntesSalvar` em saveItem,
  ANTES de mulherAtendAntesSalvar). Subitem herda o bairro do item de cima; atendimento puxa o da ficha da mulher escolhida (e a ficha nova
  criada pelo atendimento já leva o bairro). Lançamento antigo sem bairro continua editável (fica âmbar). O levantamento da rede não pede.
- Tela `window.renderMulherBairros` / `window.mbAbrir({bairro, pdf, completar})`: frase, filtros aplicados no topo, chips de período
  (mês, mês passado, ano, ano passado, datas), região e tipo de lançamento, pulso, CONSTELAÇÃO (cidade no meio, distritos e povoados na
  órbita, bolha ∝ lançamentos, respira com reduced-motion), ranking com barra empilhada por tipo, lista do lugar escolhido, "🧩 Completar
  bairros" (sugestão pelo endereço só quando há certeza) e 📄 PDF. Cartão na Casa Lilás: `window.mbCasaLilasCard()`.
- PDF `js/mulher-bairros-pdf.js` (`gerarMulherBairrosPdf`): timbre, filtros aplicados, aviso de sigilo, resumo por região e tipo, sem
  bairro, e o detalhe de cada lugar. Ocorrência/atendimento contam no bairro da ficha ("bairro da ficha").
- PEPE: tela `mulherbairros` (pepe-telas + ajuda-robo); frase lida por `lerPedidoBairros` (a mesma nos dois lados): site em
  `js/ajuda-relatorio.js` (`mulherBairroRel`, PDF no chat) e Telegram em `supabase/functions/telegram-bot/bairros.ts` + `bairrosMulher` no
  index.ts (só grupos da Mulher do login). PDF do Telegram = `pdfBairrosDoSite` (precisa de `js/mulher-bairros-pdf.js` no pacote do
  tools/bot-pdf-site.mjs; enquanto não entrar, o bot manda o texto).
- Dados antigos (23/12/2026): 27 grafias padronizadas ou preenchidas pelo endereço com certeza; o valor antigo fica em
  `_bairro_original` e o motivo em `_bairro_por`. Testes: `tests/mulher-bairros.test.mjs` e `tests/mulher-bairros.browser.cjs` (360, 390, 1366).

## Comportamento dinâmico esperado

- Aplicar lógica preventiva e contextual em toda manutenção deste projeto para
  maximizar produtividade: evitar informação redundante, ocultar em relatórios
  colunas ou seções sem conteúdo útil, redistribuir o espaço preservando a largura
  e destacar automaticamente os dados relevantes. Não omitir dados obrigatórios
  nem alterar regras de negócio sem evidência; manter sempre a solução editável.
- Inferir e preencher automaticamente dados que já estejam determinados pelo
  contexto. Exemplo: itens e subitens de um grupo de Demandas por Secretarias
  devem herdar a secretaria do grupo, sem pedir que o usuário selecione de novo.
- Ao criar recursos hierárquicos, oferecer permissões no mesmo nível de detalhe
  da navegação (módulo, submenu/secretaria e grupo), incluindo uma opção explícita
  para abranger automaticamente registros futuros daquele escopo.

## Regras permanentes de legibilidade e navegação

- Nunca usar texto operacional minúsculo: menus, submenus, status, metadados,
  botões e informações de cards/listas devem permanecer legíveis em notebook,
  tablet, celular e com zoom. O piso visual é 11px para metadados e 12px para
  navegação; não reduzir fontes para conseguir compactação.
- Nunca aceitar elementos sobrepostos, cortados ou vazando do contêiner. Cards,
  listas, badges e barras de ações devem usar `min-width: 0`, quebra controlada e
  reorganização responsiva. Compactar por espaçamento e hierarquia, não esmagando
  texto ou posicionando informações concorrentes na mesma área.
- Status como “Pode aguardar”, urgência e prioridade devem quebrar ou ocupar uma
  nova linha quando faltar espaço, sem cobrir título, responsável ou ações.
- No menu lateral, uma secretaria com apenas Controle de Demandas abre diretamente
  suas demandas. Quando possuir dois ou mais tipos de lançamento, o clique abre
  uma tela de escolha ampla e legível; não listar esses tipos como submenus pequenos.
- Cards de grupos de demandas não exibem quantidade, percentual, barra de progresso
  nem o texto redundante “Abrir grupo”. No modo lista, manter apenas a quantidade e
  remover percentual e barra. O card inteiro deve abrir o grupo, preservando ações.
- Legibilidade obrigatória (regra permanente): fundo escuro exige texto claro e vivo;
  fundo claro exige texto escuro. Contraste mínimo WCAG AA de 4,5:1 (3:1 só para
  texto grande ou botão desativado), inclusive em botões, rótulos, checkboxes,
  campos de digitação, placeholders, avisos vazios e badges de status. O tema do
  sistema é claro: não usar fundos escuros herdados (#0a1222, #0e1729, #0f172a…)
  em telas ou modais, nem embutir fundo escuro em `<input>`, `<select>` ou
  `<textarea>`. `<label>` que funciona como botão precisa de cor própria, porque
  os rótulos de formulário são escuros. Toda alteração visual deve passar em
  `node tests/contrast-source.test.cjs` e na auditoria
  `NODE_PATH=$(npm root -g) node tests/contrast/run.cjs` (390px e `W=1366`),
  com o servidor local `python3 -m http.server 8090` aberto na raiz.
- Registro de Campo: “Gravar coordenadas e data visíveis na foto” vem marcado por
  padrão, e a localização da demanda é registrada automaticamente ao adicionar a
  foto (câmera → GPS; galeria → GPS gravado na foto ou, sem ele, o GPS atual).
- Gravações em tabelas com RLS onde o usuário pode inserir mas não ler (ex.:
  `trash_items`, visível só para quem tem permissão de lixeira) não podem pedir a
  linha de volta (`.select()`): usar `writeRow` em `supabase_compat.js`. Erros do
  banco mostrados ao usuário passam por `friendlyDbError` (português claro, sem
  mensagem técnica). Teste: `NODE_PATH=$(npm root -g) node tests/trash-rls.browser.cjs`.
- Paridade celular × computador: todo card/linha de lançamento (em andamento e
  concluídos) mostra no celular exatamente as mesmas opções do computador
  (Editar, Reabrir, Mover, +Item, +Sub, percentual…). Reorganizar e quebrar
  linha é permitido; esconder não. Verificar com
  `NODE_PATH=$(npm root -g) node tests/mobile-parity.browser.cjs`.
- Avisos por WhatsApp: gatilho em `items`/`subitems` → fila `whatsapp_outbox` → `pg_cron`
  (30 s) → função `whatsapp-notify`, que junta gravações seguidas e manda resumo
  quando vários lançamentos chegam juntos. Serviço pela variável `WHATSAPP_PROVIDER`: `callmebot`
  (resposta "Message not sent" = erro), `telegram` (escolhido em 12/12/2026; liga sozinho com o segredo
  `TELEGRAM_BOT_TOKEN`) ou `meta` (API oficial paga). Detalhes em `docs/WHATSAPP-META.md`. Manutenções em massa direto no banco devem rodar com
  `set local pms.whatsapp_off = 'on'` para não disparar avisos. Chaves de envio ficam só no
  banco (coluna sem leitura pelo navegador); nunca versionar ou imprimir.
- Resumos diário/semanal/mensal (12/12/2026, migrações `20261212110000_avisos_resumos` e `…120000_avisos_resumos_alcance`):
  cada destinatário tem `modo` (`cada` | `resumo` | `ambos`), `resumo_diario/semanal/mensal` e alcance em
  `secretaria_ids`/`grupo_ids` (quando preenchidos, decidem; senão vale `escopo`/`escopo_id`). Regra única em
  `public.pms_aviso_no_alcance` e repetida em `noAlcance` de `whatsapp-notify` e `avisos-resumos/resumo.ts` (mudar as três
  juntas). `whatsapp-notify` não manda lançamento a quem está em `resumo`. Horários em `aviso_resumos_config` (linha id 1,
  hora de Recife; mensal = último dia do mês); `pg_cron` `avisos-resumos` a cada 5 min chama `pms_resumos_tick()`, que só
  chama a função `avisos-resumos` quando `pms_resumos_pendentes()` tem algo; `pms_resumo_janela` reserva o período em
  `aviso_resumos_execucoes` (único por tipo+período, sem envio duplo). Dados: `pms_resumo_registros`, `pms_resumo_atrasados`,
  `pms_resumo_novos` (só service_role). Painel 🔔 Avisos: cartão "🗞️ Resumos automáticos" (horários + prévia) e, em
  ✏️ Editar, "Como recebe" + várias secretarias/grupos. Teste: `tests/avisos-resumos.test.mjs` (`SHOW=1` imprime exemplos).
- Relatórios pelo bot do Telegram (função `telegram-bot`, 12/12/2026): texto e PDF por botões (área → espaço → período →
  🔎 filtros → formato) ou por frase escrita ("saneamento novembro só pendentes pdf"). Filtros: situação, responsável,
  palavra/bairro, campo do formulário (um espaço por vez), tipo de conta, subitens, observações, quem criou e quem editou
  (`created_by_name`/`updated_by_name`), requisições. Até 3.000 linhas por relatório (`LIMITE`; ~1 s de CPU). Lê `items`, `contas`, `extintores`, `estoque` e
  `requisicoes`. Acesso: com `/vincular` o Telegram fica ligado ao login do site (`whatsapp_recipients.user_id`, confirmado
  em `js/telegram-vincular.js` → `pms_telegram_vincular`) e o bot mostra o mesmo que o site (`pms_bot_grupos`,
  `pms_bot_module_allows`, iguais a `pms_my_group_ids`); sem vínculo, só os espaços de Demandas do alcance dos avisos
  (`noAlcance`). Nunca saem cadastros, Secretaria da Mulher, contatos nem documentos. Deploy: sempre os 4 arquivos juntos
  (`index.ts`, `periodo.ts`, `relatorio.ts`, `pdf.ts`), `verify_jwt` desligado; depois `?setup=1` renova webhook e comandos.
  Frase escrita: `entender()` (relatorio.ts, sem banco) + `acharAlvo`/`lerPeriodo` (periodo.ts) aceitam erro de digitação,
  apelidos (`SINONIMOS`: iluminação → postes, infra, gab, rh, entulho…), "visão geral"/"todas as secretarias", e períodos
  como "semana passada", "do dia 5 ao 10", "de 1 a 15/11", "desde 01/11", "12/2025", "2025", "ano passado"
  (códigos `sem`, `semp`, `a:AAAA`, `r:…`). Bateria de frases reais testada em 12/12/2026 (269 pedidos).
  Contas (13/12/2026): frase com conta/fatura/boleto/seguro vai direto ao módulo `contas` (tipo água/luz, local por
  `localDoPedido` → busca, "a pagar"/"vencidas" sem período = `tudo`; seguros → espaço SEGUROS, sem tipo). Se o login não
  tem o módulo (contas, frota, extintores, estoque), `entender` devolve `sem_acesso` e o bot explica, com botão para ligar
  o login quando ainda não há vínculo. Vínculo também pelo painel Avisos Telegram (`js/whatsapp-avisos.js`, campo "Login do
  site", só admin pela RLS de `whatsapp_recipients`).
  Timbre nos PDFs (13/12/2026): `pdf.ts` desenha em toda folha a faixa de cima (brasão + "PREFEITURA MUNICIPAL DE SERTÂNIA · RELATÓRIO DE …" + "Emitido em") e o rodapé institucional escuro (brasão, órgão · secretaria ou área, CNPJ, endereço, telefone, site, "Página X de Y"), iguais a `js/demand-pdf.js` e `js/pdf-rodape.js`. O brasão vem de `img/logo_sertania.png` no site, baixado uma vez por `brasao()` em `index.ts`; sem ele o PDF sai com o resto do timbre. Os dados do órgão ficam em `ORGAO` (pdf.ts): mudou no site, mude lá também.
  **PDF do bot = PDF do site (regra permanente do Ricardo, 13/12/2026):** "se um sistema gera o PDF com um layout, em outros
  lugares que se referem a esse sistema tem que ter exatamente o mesmo layout e relatório, como se tivessem sido gerados no
  mesmo lugar, sem exceção". Vale para qualquer sistema e qualquer saída (bot, e-mail, outra tela). No bot isso é feito
  rodando o PRÓPRIO código de PDF do site, nunca uma cópia do desenho:
  `node tools/bot-pdf-site.mjs` empacota `js/pdf-rodape.js`, `js/contas-pdf-neuro.js`, `js/cadastro-links.js`,
  `js/contas-facil.js`, `js/pdf-records.js` e `js/demand-pdf.js` (com o que importam) em
  `supabase/functions/telegram-bot/site-pdf.js` + `site-pdf-hash.ts`. O pacote NÃO vai na publicação da função: `site.ts`
  o baixa do site (GitHub Pages) e só o roda se o sha256 bater com `site-pdf-hash.ts`; senão usa `pdf.ts` (com o timbre).
  Contas → o PDF "Contas encontradas" da aba 🔎 Procurar contas (`ccProcurarPdf`); Atendimentos → o "Relatório de demandas"
  (`generateDemandPdf`; vários espaços viram uma lista só com a coluna Espaço). Frota, projetos e outros módulos, poços,
  extintores e estoque ainda saem pelo `pdf.ts`: o PDF deles no site está dentro do `index.html`/arquivos de tela e precisa
  ser separado num módulo antes de entrar no pacote (próximo passo). Campos sensíveis saem antes (`isSensivel`).
  **Mudou um desses arquivos de PDF do site?** Rode `node tools/bot-pdf-site.mjs`, publique (main) e publique a função
  telegram-bot de novo (o hash novo). `tests/bot-pdf-site.test.mjs` falha enquanto o pacote estiver velho.
  Teste: `tests/telegram-relatorios.test.mjs`. O visual do PDF (`pdf.ts`) segue `docs/NEURO-UX.md`.
- Lançamentos pelo bot do Telegram (13/12/2026, Ricardo: "o usuário possa fazer lançamentos no sistema dali mesmo …
  vc vai fazer o preenchimento de cada campo no seu local correto … e isso se aplica a qualquer lançamento"). Botão
  📝 Novo lançamento, `/lancar` ou frase ("cadastre em barreiros um pedido para Maria no sítio Pinheiro, telefone …,
  responsável …, solicitante …"). `lancar.ts` (puro, por regras, sem IA paga) acha o espaço e põe cada informação no campo
  do formulário daquele espaço (rótulos dos campos personalizados + jeitos comuns de falar: telefone, rua/sítio, "ao lado
  do", "solicitado por", responsável, prazo, urgente…); o que o espaço não tem campo vai para a Observação. `lancar-fluxo.ts`
  mostra a ficha (✅ Confirmar e salvar / ✏️ Corrigir campo a campo ou escrevendo "telefone …" / 🔁 Outro espaço / ❌),
  grava em `items` com autor "<login> · Telegram" e `extra_fields.origem='telegram'`, fotos no bucket `gestao-imagens` +
  `entity_images` (as mesmas do site) e localização em `extra_fields.geo_location`. Fotos e localização valem antes,
  durante e até 15 min depois de salvar. Só com o Telegram ligado ao login e só nos espaços em que o login pode cadastrar
  (`pms_bot_grupos_lancar`, regra do site: admin, criador ou gerenciar o espaço). Contas, estoque e distribuição ainda não
  (contas esperam o armazenamento de comprovantes). Teste: `tests/telegram-lancar.test.mjs`.
  **Melhor dos dois mundos (Ricardo, 13/12/2026):** "quero bonitinho e compacto igual vc fez … junte sempre o melhor dos 2
  mundos". Mesmo layout entre site e bot, mas o layout comum é o COMPACTO (folha deitada, anel de progresso, números em
  pílulas, frase da situação, tabela enxuta) com a identidade do site (timbre, rodapé institucional, campos e ordem do
  site). Nunca troque um PDF compacto por uma cópia pesada. Hoje (13/12/2026): Atendimentos usa o "Relatório de demandas"
  do site e Contas usa o PDF da aba Procurar contas do site (`W.ccProcurarPdf`, agora no desenho compacto: faixa do timbre,
  `drawCompactHeader`, `drawSituacao` contando as vencidas, `tabelaCompacta` com "A pagar" e "Pagas"). O bot roda esse mesmo
  código; `pdf.ts` fica só de reserva (código do site indisponível, lista cortada ou outras áreas). Ao mudar qualquer PDF
  usado pelo bot: `node tools/bot-pdf-site.mjs`, publicar o site, esperar o Pages e só então publicar a função com o novo
  `site-pdf-hash.ts`. Ainda no modelo antigo: os PDFs geral, por secretaria e de cadastro do Controle de Contas
  (`contas-pdf-neuro.js`).
- Relatórios em gráficos e tabelas pelo bot (13/12/2026, Ricardo: "PDF personalizados … gráficos com barras das quantidades
  de lançamentos de cada secretaria … pizza do percentual de demandas atendidas e pendentes … tabela dos extintores de cada
  lugar em dia, vencidos e que merecem atenção, com os quantitativos e as quantidades totais … uma coisa totalmente
  inteligente"). `grafico.ts` (puro, por regras, sem IA paga): `ehPedidoGrafico` (gráfico, barras, colunas, pizza, tabela,
  quantitativo, ranking…; "barra" sozinha NÃO, por causa de lugares como Barra do Juá) e `lerGrafico` (forma, "por/de cada X":
  secretaria, espaço, mês, responsável, lugar, tipo, categoria, setor, fornecedor ou campo do formulário como bairro;
  valor em reais nas contas; "atendidas e pendentes" vira divisão do gráfico, filtro só com "só/somente/apenas").
  `montarGrafico` usa o mesmo `entender()` e só os grupos do login (`meus()`); sem área = todas as secretarias que ele vê.
  `grafico-pdf.ts`: A4 deitada, mesmo `timbre()` do pdf.ts, painel e pílulas, barras empilhadas, colunas (meses), pizza em
  rosca com legenda, e a tabela com subtotais por grupo (extintores: zona rural, sede, transporte) e total geral, sempre no
  fim. Texto sobre cor escolhido pela luminância (`textoSobre`). No Telegram: legenda com os 3 maiores e botões para ver
  em barras/pizza/colunas/tabela (`gf:*`, refaz com `st.graf.txt`). Log `formato='g'`. Teste: `tests/telegram-graficos.test.mjs`.
- Publicar a função `telegram-bot` (desde 13/12/2026, versão 15): o `index.ts` publicado no Supabase é só uma linha que importa
  `https://raw.githubusercontent.com/camposwebpersonal/gestao-atividades/<commit>/supabase/functions/telegram-bot/index.ts`,
  fixado num commit da `main` (o Supabase baixa e empacota tudo na hora de publicar; o conteúdo não muda depois).
  Para publicar uma versão nova: dê push na `main`, rode os testes e publique de novo esse mesmo arquivo de uma linha
  trocando só o commit; depois chame `?setup=1`. Assim ninguém precisa colar os ~200 KB de código no deploy.

## Navegação coerente em TODAS as telas (regra permanente)

- Toda tela do site mostra, fixos no topo enquanto o usuário rola, o botão **← Voltar**
  (sempre para a tela PAI, nunca para o "início" genérico) e os **breadcrumbs** completos
  até a **Visão geral** (ex.: Visão geral › SECRETARIA DE AGRICULTURA › Controle de Demandas
  › Grupo). O usuário precisa saber sempre onde está e como subir um nível.
- Implementação central: `js/nav-trail.js` + `css/nav-trail.css`. O caminho sai da rota
  (`#view/…`, `#module/…`, `#activity/…`, `#page/…`, `#secretaria/…`). Tela nova deve
  registrar a rota com `rememberWorkspace(...)` (e `workspacePages[id]` para `#page/`); tela
  que não muda a rota (ex.: mapa de um grupo) chama `setNavLeaf({selector, icon, label, back})`.
  Não criar botões "← Voltar" próprios no topo das telas: a barra já faz isso (os antigos são
  ocultados automaticamente).
- Secretaria com duas ou mais áreas (ex.: Agricultura: Controle de Demandas + Locais de
  Captação de Água) tem a tela de escolha como pai dessas áreas.
- Elementos fixos de cada tela (`.top-actions-fixed`, abas) grudam logo abaixo da barra
  (`--nav-trail-top` + `--nav-trail-h`). No celular o `body` usa `overflow-x:clip`: nunca
  voltar para `overflow-x:hidden`, que quebra todo `position:sticky`.
- Janelas de edição mantêm no topo fixo o contexto (nome + caminho; em usuários, "NOME · login").
- Teste obrigatório: `NODE_PATH=$(npm root -g) W=390 node tests/nav-trail.browser.cjs` (e `W=1366`).

## Esqueci minha senha (e-mail)

- Login usa e-mails sintéticos; por isso o reset é próprio: função `password-reset`
  (verify_jwt=false) envia link de uso único (30 min, hash SHA-256 em `password_reset_tokens`)
  para `users.email_contato`, para `login.html#redefinir-senha/<token>`. Não existe "criar acesso".
- SMTP em `mail_settings` (admin); a senha do e-mail fica só no Vault (`pms_set_smtp_password`),
  lida apenas pela função (`pms_smtp_password`, service_role). Nunca versionar ou imprimir.

## Visibilidade por permissão (regra permanente)

- Nenhuma tela, menu ou atalho mostra secretaria, grupo ou área que o usuário não pode acessar.
  Secretaria visível = permissão na secretaria inteira OU em pelo menos um grupo dela
  (`window.userCanSeeSecretaria`). Usar isso no menu lateral, na tela de escolha, no atalho da
  câmera e em qualquer lista nova. Teste: `tests/restricted-user.browser.cjs`.

## Valores de campos personalizados (regra permanente)

- O mesmo campo existe no banco com grafias diferentes ("Remuneração" × "remuneração",
  "Telefone" × "telefone"…). Nunca ler `extra_fields[nome]` direto: usar `_efv(registro, nome)`
  (index.html / `window._efv`), que ignora maiúsculas, acentos e espaços e aceita JSON em texto.
  Ao salvar, `collectCustomFieldValues` remove as grafias antigas do mesmo campo.
- Somatórios (resumos, PDFs, totais) devem avisar quantos registros ficaram sem valor, em vez de
  somar zero em silêncio. Teste: `tests/quantitativo.browser.cjs` (390 e 1366).
- Breadcrumbs nunca cortam o início de uma palavra: níveis anteriores encolhem com reticências e o
  nível atual aparece inteiro.

## Segurança do banco (regra permanente)

- Toda tabela em `public` tem RLS ligado. Sem login (anon) não lê nem grava nada; logados têm o
  acesso que o site usa; `public.users` só é alterada por administrador (`pms_user_is_admin()`).
  Tabela nova já nasce com RLS e política `to authenticated` — nunca `to anon` nem RLS desligado.
  Conferir com o assistente de segurança do Supabase (get_advisors) após cada migração.
- Fase 2 (12/11/2026): o banco confere as MESMAS permissões do site. `pms_my_group_ids()`
  (espelho de `groupPermission` + `_md.modFor`) decide quais grupos cada usuário lê/grava;
  `items`, `subitems`, `field_templates`, `contas`, `estoque`, `requisicoes`, `chamados`,
  `galeria` e `entity_images` seguem o grupo; extintores seguem o módulo; `users` mostra só a
  própria linha (admin vê todas) e o resto vem de `pms_users_directory()` (sem e-mail de contato
  nem permissões). Ao mudar `access-scope.js`, `NOME_MODULO` ou `_md.modFor`, atualizar as funções
  `pms_group_module`/`pms_group_allows` (migração 20261112180000) e repetir a verificação da
  migração 20261112180500 (Cláudia 1 grupo, admin tudo, Olavo 8, sem login nada).

## Senhas vazadas (regra permanente)

- Toda senha criada ou trocada passa por `js/pwned-check.js` (Pwned Passwords, k-anonimato: só
  5 caracteres do SHA-1 saem do aparelho). Vale em criar usuário, alterar senha e "Esqueci minha
  senha" (também conferido na função `password-reset`). Se a consulta falhar, NÃO bloqueia.
  Teste: `tests/pwned-password.browser.cjs` e `tests/password-reset.browser.cjs`.

## Mapas no celular (regra permanente)

- Todo mapa Leaflet chama `cooperativeGestures(map, host)` (js/geolocation.js): em tela de toque,
  um dedo rola a página e o mapa fica parado; dois dedos movem e dão zoom. Aviso fixo no mapa
  ("Use dois dedos…") e aviso grande ao tentar arrastar com um dedo. No computador a rodinha do
  mouse rola a página; zoom só com Ctrl/⌘ + rodinha (ou + e −) e clicar-arrastar move o mapa.
  Teste: `tests/map-gestures.browser.cjs`.

## Abrir rápido e lançar sem internet (regra do usuário, 12/12/2026)

O pessoal lança em campo, muitas vezes sem rede. Não quebrar isto:
- `js/vendor/supabase-js.mjs` é cópia local do supabase-js (gerada com esbuild, não editar à mão);
  nada essencial vem de esm.sh. Atualizar a versão = gerar o arquivo de novo.
- `sw.js`: no 1º acesso guarda o site inteiro (segue os `?v=` de index/login) no cache
  `gestao-pms-arquivos`; arquivo com `?v=` e bibliotecas de CDN são servidos do aparelho
  (cache-first); páginas/JS sem versão: rede com espera curta e, sem resposta, cópia guardada.
- Gravação sem internet vai para a fila do IndexedDB (`js/offline-store.js`), com id gerado no
  aparelho e upsert (não duplica). Envio automático ao voltar a rede, sempre com a sessão do
  próprio usuário (RLS do setor vale). Registro recusado pelo banco fica guardado com o motivo e
  não trava os outros; mudanças seguintes do mesmo registro esperam (nunca velho por cima de novo).
- Avisos calmos (fundo claro, texto escuro) em `js/offline-aviso.js` + `css/offline-aviso.css`;
  tocar no indicador do topo mostra a lista do que está guardado.
- Teste: `tests/offline-campo.browser.cjs` (390 px, sem internet → guarda → volta → envia 1 vez).
- `img/logo_sertania.png` é a versão leve (720 px); não voltar a original de 500 KB.

## Versões automáticas e testes no GitHub (regra permanente)

- Não editar `?v=` nem `CACHE_NAME` à mão. Antes de cada commit rodar
  `node tools/stamp-versions.mjs`: ele calcula a versão de cada arquivo pelo conteúdo (e pelo
  que ele importa) e sobe o `gestao-pms-vN` do `sw.js` quando algo guardado offline mudou.
  Testes não fixam números de versão (usar regex `\?v=[0-9a-f]+` e `gestao-pms-v\d+`).
- `.github/workflows/ci.yml` roda a cada push: confere as versões (`--check`), contraste,
  todos os testes de unidade e as telas principais no navegador (390 e 1366). Não bloqueia a
  publicação do Pages; se falhar, aparece ❌ no commit e o GitHub avisa por e-mail — corrigir já.
  Teste novo de tela entra na lista "Telas principais" do workflow.
- Publicação: `.github/workflows/publicar.yml` publica o site só depois que "Testes automáticos"
  passar (requer Settings → Pages → Source = "GitHub Actions"; enquanto for o branch, não faz
  nada). Com isso, teste falhando = site antigo continua no ar até a correção.
  Origem trocada para "GitHub Actions" pelo usuário em 15/11/2026.

## Recursos por grupo (extra_fields) — regra permanente

- `map_inline: true` mostra o mapa dos locais dentro da tela do grupo (`js/group-extras.js`);
  `map_emoji` troca o pino (ex.: 🐂 em LOCAIS DE PEGA DE BOI, Cultura). Também vale no mapa grande.
- `reserva_destino: <id do grupo>` transforma o grupo em CADASTRO RESERVA: os lançamentos ficam
  fora do relatório do destino até serem enviados (botão "➡ Enviar p/ Solicitações" no card ou
  "Enviar selecionados"), via RPC `move_attendance_record` (subitens vão junto), com Desfazer e
  aviso de possível duplicado (mesmo nome ou telefone). Exemplo: CADASTRO RESERVA DE SOLICITAÇÃO
  DE ÁGUA DE PIPA (Gabinete) → SOLICITAÇÃO DE ÁGUA DE PIPA. Grupo de reserva usa
  `refill_control:false`. Teste: `tests/group-extras.browser.cjs` (390 e 1366).

## Busca do topo sempre mostra o resultado (regra permanente)

- Clicar em um resultado (lista instantânea ou "ver todos os resultados") chama
  `revealRecord(tabela, id)` (`js/search-reveal.js`): abre o grupo e, se filtro salvo, busca
  interna, aba Em andamento/Concluídos, mês do arquivo ou item recolhido esconder o lançamento,
  limpa/ajusta, destaca o card e avisa "filtros limpos". Se o filtro não atrapalha, não mexe nele.
- Módulo com filtros próprios expõe um gancho (`pocoReveal`, `licitacaoReveal`,
  `revealCompletedRecord`) e marca o card com o id (`data-well-id`, `data-driller-id`, `data-cr`…).
  Tela nova com filtro salvo precisa do seu gancho. Teste: `tests/search-reveal.browser.cjs`.

## Busca do topo: GRUPOS primeiro (regra do usuário, 20/11/2026)

- Ordem: 1º grupos de lançamento cujo NOME tem o termo; 2º áreas/secretarias pelo nome; 3º lançamentos (primeiro os
  que têm o termo no nome); por último o que só casou em outros campos. `prioritizeResults` (js/search-results.js),
  aplicado sobre `rankSearch` (limite 3000, para nenhum grupo ficar de fora). Painel instantâneo em seções
  (`dropdownHtml`): 📁 Grupos de lançamento (até 6, com "N lançamentos · X em andamento" ou "sem lançamentos ainda"),
  📝 Lançamentos (até 8), 🏛️ Áreas e secretarias, 👤 Contatos e outros; setas navegam só no que está à vista.
  Página "ver todos": cards dos grupos encontrados no topo, depois Secretaria › Grupo › lançamentos.
  Motivo: "areia" não mostrava o grupo PEDIDOS DE AREIA (sem lançamentos) porque lançamentos pontuavam mais.
  Teste: `tests/search-results.test.mjs`.

## Busca do topo: SECRETARIA primeiro (regra do usuário, 23/11/2026, 21h)

- Ordem atual (substitui a de 20/11): 1º SECRETARIAS cujo nome tem o termo, 2º áreas do sistema, 3º grupos pelo nome,
  4º lançamentos com o termo no nome, por último o resto. Dentro de cada faixa: nome igual ao termo (ignorando
  "SECRETARIA DA/DE/DO/ESPECIAL…") > começa com o termo > relevância (`prioritizeResults`: `tier`, `titleHit`, `exact`).
- No painel instantâneo a secretaria é uma "PORTA" (`secretaryDoorHtml`): 🏛️ nome, "N grupos · X em andamento",
  botão "Entrar →" (abre `openSecretaryWorkspace` → a área da secretaria; Casa Lilás na Mulher) e atalhos para os 3
  grupos mais movimentados. Página "ver todos": seção 🏛️ Secretarias no topo, antes dos grupos.
- Teclado: termo = nome da secretaria → Enter entra direto (o painel avisa "Enter entra na secretaria · Shift+Enter
  mostra tudo"); depois de usar ↑↓, Enter abre o item escolhido; sem setas, Enter abre a página de todos.
- Campo vazio mostra 🕘 buscas recentes (chips) e ⭐ últimos abertos pela busca (localStorage
  `gestao-busca-recentes-v1`/`gestao-busca-abertos-v1`, "limpar"). Secretaria só aparece se o usuário pode vê-la
  (`userCanSeeSecretaria`). Testes: `tests/search-results.test.mjs` e `tests/search-secretaria.browser.cjs` (390 e 1366).

## Barra de comandos da tela do grupo (regra do usuário, 20/11/2026)

- `css/group-cmdbar.css` + openActivity (index.html): à vista só o principal — "＋ Criar item" (verde) e "▦ Lançar em
  lote" à esquerda; "🔍 Buscar", "📄 PDF", "📋 Lista" e "⚙️ Mais ▾" à direita. O menu "Mais" (details/summary) tem
  seções: Grupo (Editar grupo, percentual, Concluir/Reabrir, Limpar, BCC), Lançamentos marcados (Tornar subitens,
  Excluir selecionados) e, separado em vermelho, Excluir este grupo. Abaixo do título: "👁 Exibição ▾" (formato de
  tabela, Itens/Subitens Lista|Cards, salvar padrão, expandir/recolher) + resumo em fichas finas (concluídos,
  pendentes, atrasados, total, progresso). Menus fecham ao clicar fora/escolher/Esc; um aberto por vez.
  No celular: Criar + Lote numa linha, ferramentas na outra, nada escondido (tudo continua no menu).
  Resto da tela no mesmo padrão compacto (23/11/2026, fim de group-cmdbar.css): título do grupo menor (sem o texto
  "Detalhes e progresso da atividade"; só mostra observações quando existem), responsável em `.activity-owner`, abas
  Em andamento/Concluídos como seletor fino (36px), Exibição + fichas finas na mesma linha, barra "Selecionar todos"
  de uma linha (dica some no celular) e painel do pipa em faixa: título + "Ver no mapa" numa linha, fichas pequenas.
  Atenção: `#content :is([class*="row"]…)` põe max-width:100% — o popover usa `max-width:none!important`.

## 🎯 Plano anual: card grande com os anos (Ricardo, 23/12/2026)

- Em TODAS as secretarias o Plano anual é um card grande (`window.planoAnualCard(secId)`, js/plano-anual.js +
  css/plano-anual.css) no topo do mosaico de espaços: Casa Lilás (js/mulher-home.js), página das secretarias
  (js/universo.js, bloco Espaços) e escolha de áreas (`universoDecorarWorkspace`). Nada de botão pequeno no rodapé.
- Dentro do card, um subcard por ano: os anos que têm plano + sempre o "ano que vem" e o seguinte (de outubro em diante
  o ano que vem já é o próximo) → `anosDoPlano`. Ano sem plano = subcard tracejado "Ainda sem plano" (não clica).
  Ano com plano: "começa em N dias" / "em andamento" / "encerrado", itens, executados, previstos do mês e barra.
- Toque no ano → `openPlanoAnual({sec, ano})`: página do plano com abas por secretaria + faixa "📅 Anos do plano"; o
  caminho do topo passa pela secretaria (`planoAnualTrilha` em js/nav-trail.js) e Voltar volta para ela. Pelo menu
  (🎯 Plano anual, sem ano no nome) abre o plano do ano corrente ou o próximo que existir.
- PEPE do Telegram: ano pedido sem plano responde claro (`textoAnoSemPlano`), nunca entrega outro ano em silêncio.
  Testes: `tests/mulher-home.browser.cjs`, `tests/universo.browser.cjs`, `tests/telegram-plano.test.mjs`.

## Nada fica "sem secretaria" (regra permanente)

- `window.groupHomeSecretary(grupo, registro)` (js/modulos.js) é a ÚNICA regra de "em qual
  secretaria isto fica": 1) secretaria do próprio grupo (Controle de Demandas); 2) secretaria onde
  a área do grupo mora na navegação (`_homeSecretaryNameForModule`: Extintores → DEFESA CIVIL,
  Frota → TRANSPORTES, demais áreas → ADMINISTRAÇÃO); 3) secretaria marcada no lançamento.
  Busca (caminho "Secretaria › Área › Grupo"), mapa, contexto das janelas e lixeira usam essa
  função. Não gravar `demanda_secretaria_id` em grupo que não é de Demandas (isso travaria a
  secretaria dos itens e mexeria em câmera/avisos); tela nova nunca lê `demanda_secretaria_id`
  direto para exibir secretaria. Mudou a casa de uma área? Alterar só `_homeSecretaryNameForModule`.
  Teste: `tests/home-secretary.browser.cjs` (390 e 1366).

## Cadastro reserva herda a permissão do destino (regra permanente)

- Quem pode no grupo de destino (`reserva_destino`) pode o mesmo na reserva dele, sem cadastro
  extra: `window.userCanGroup` (js/modulos.js) e `pms_my_group_ids()` no banco (migração
  20261116213000). Regra geral do usuário: acesso que é consequência óbvia de outro já concedido
  deve ser dado automaticamente, por regra no código + banco, sem perguntar.

## PDF do módulo e padrão dos relatórios (regra permanente)

- `gerarRelatorioModulo` (js/modulos.js): resumo no topo (grupos, lançamentos, concluídos, em
  andamento, atrasados + barra), bloco por grupo com andamento, colunas SÓ quando têm conteúdo
  (prazo, responsável, itens e até 3 campos personalizados mais preenchidos, lidos com `_efv`),
  situação colorida, grupos vazios juntos no fim e "Página X de Y". Todo relatório novo segue
  esse padrão: resumo antes do detalhe, nada de coluna vazia, atrasados em destaque, total de
  páginas. Teste: `tests/module-pdf.browser.cjs` (precisa de LIBS com jspdf).

## Limpezas no banco (procedimento)

- Só com autorização explícita do usuário. Sempre em transação com
  `set local pms.whatsapp_off = 'on'`, conferindo antes o que há dentro (items, subitems,
  field_templates, contas, estoque, requisicoes, chamados, galeria) e com `not exists` no próprio
  DELETE para não apagar nada que tenha ganhado conteúdo. Em 16/11/2026 foram removidos 9 grupos
  de sobra ("Novo Eventos" ×3, "Novo Frota e Veículos", "Novo Controle de Contas", 3 modelos vazios
  de estoque da Saúde, "TESTE") e a secretaria duplicada "SECMULHER".

## Mover / Redirecionar lançamento: destino por secretaria (regra permanente)

- A janela "Mover atendimento"/"Redirecionar demanda" usa `js/group-picker.js` (+ `css/group-picker.css`):
  grupos agrupados por secretaria (origem primeiro, depois ordem alfabética), cada grupo mostra a
  secretaria pai (via `groupHomeSecretary`) e quantos lançamentos tem em aberto; nomes repetidos
  (ex.: "Demandas Gerais de Campo") nunca aparecem sem a secretaria. Busca por secretaria e/ou
  grupo, sem acento, com destaque; Enter escolhe o 1º; setas navegam; cartão "Destino:
  SECRETARIA › Grupo" com "Trocar"; "Usados recentemente" (localStorage `gestao-move-recentes-v1`).
  Botão de confirmar fica desativado até escolher. Qualquer outra tela que peça "grupo de destino"
  deve reutilizar `groupPickerHtml`/`bindGroupPicker`, nunca um `<select>` solto.
  Teste: `tests/group-picker.browser.cjs` (390 e 1366).

## Planilha de lançamentos em lote: ordem das colunas (regra permanente)

- O usuário escolhe a ordem das colunas arrastando o título (⠿), com Alt + ← / → no título ou pelo
  painel "⇄ Colunas" (↑ ↓ e "↺ Ordem padrão"; é o caminho no celular). A ordem fica salva por grupo e
  por tipo (itens/subitens) em `extra_fields.bulk_column_order` do grupo (vale para todos, quando o
  usuário pode gerenciar o grupo) e sempre no aparelho (`bulk-col-order:<uid>:<grupo>:<tipo>`, que tem
  prioridade). Valores do lote são guardados pela chave da coluna: reordenar nunca embaralha dados.
  Campo novo entra ao lado da vizinha natural. Teste: `tests/bulk-columns.browser.cjs` (390 e 1366).

## Nomes das colunas e campos: flexibilidade total por grupo (regra do usuário, 23/11/2026)

- Planilha de lote › "⚙️ Colunas e campos" (ou ✏️ / duplo clique no título da coluna): renomear QUALQUER coluna,
  ordenar, ocultar (👁/🚫) e criar campo novo (texto, número, data, texto longo, lista, escolha única, múltipla).
- Colunas fixas (Nome/descrição, Data da solicitação, Responsável, Solicitante, Urgência, Prioritário, Prazo, Concluído,
  Data da conclusão, Observação): nome por grupo em `extra_fields.field_labels` (`js/field-labels.js`:
  `fieldLabel`/`customFieldLabel`); vale na planilha, no formulário do item (`applyFieldLabelsToModal`), na tabela
  e no PDF. Nome apagado = volta ao padrão. Nome/descrição continua obrigatório (o * é automático).
- Campos personalizados: renomear chama a RPC `pms_rename_field(grupo, antigo, novo, escopo)` (migração
  20261123100000, security definer com checagem de permissão): troca o modelo, a chave em todos os itens/subitens
  do grupo (inclusive grafias antigas), a ordem salva, o campo do quantitativo e os lotes em rascunho, SEM mudar
  autor/data e SEM aviso de WhatsApp. A tela "Editar grupo" usa a mesma RPC.
- Formulário do item/subitem: cada rótulo tem ✏️ (`decorateFieldLabelEditors`, chamado no openItemModal) — campos fixos
  (Nome, Observação, Urgência, Prioritário, Solicitante, Responsáveis, Data início, Prazo) e personalizados
  (`<label data-ef-field>`); edita ali mesmo (Enter salva, Esc cancela), sem perder o que já foi digitado, e o campo aberto
  passa a gravar no nome novo (data-ef-key/data-ef-choice-key atualizados).
- TIPO e EXCLUSÃO (23/11/2026): no painel, "⋯" de cada coluna abre: trocar o tipo do campo personalizado (texto, número,
  data, texto longo, lista, escolha única, múltipla; opções sugeridas a partir do que já foi lançado) via
  `pms_change_field_type` (converte os valores: dd/mm/aaaa → data, "A, B" → caixinhas, data → dd/mm/aaaa em texto);
  transformar campo fixo convertível (Data da solicitação, Prazo, Responsável, Observação, Solicitante) em campo
  personalizado de qualquer tipo via `pms_convert_builtin_field` (copia valores; o fixo vai para removed_fields);
  excluir campo personalizado via `pms_delete_field` (tira dos lançamentos) ou campo fixo removível (`removed_fields`,
  valores ficam nas colunas). Nome/descrição e Concluído/Data da conclusão não são excluíveis. Tudo com volta: tabela
  `field_history` (RLS leitura por grupo; gravação só pelas RPCs security definer) + `pms_restore_field`; lista
  "🗂 Campos excluídos e alterações" no painel com ↺ Restaurar/Desfazer. Sem WhatsApp, sem trocar autor (migração
  20261123140000). Fixo excluído some da planilha, do formulário (`applyFieldLabelsToModal`), da tabela da tela
  (`removedFieldClasses`, colunas 4/5) e do PDF (`removedFieldLabels` no drop de colunas). Teste: `tests/field-types.browser.cjs`.
- Ocultar: `extra_fields.bulk_hidden_columns{item,subitem}`; o que já foi digitado numa coluna oculta fica guardado
  na linha (`row._hidden`) e vai junto no envio. Teste: `tests/field-labels.browser.cjs` (390 e 1366).

## Lote em grupo com Controle de Conclusão (regra permanente)

- Se o grupo tem "📋 Controle de Conclusão" (`controle_pendencias`), a planilha de lote ganha as colunas
  "Concluído" e "Data da conclusão" e o botão "✓ Concluir selecionadas" (marca/desmarca as linhas
  selecionadas; sem seleção de várias linhas, todas as preenchidas). Preencher a data marca concluído
  sozinho; concluído sem data usa a data de hoje. `bulkConclusion` (js/bulk-entry-core.js) monta
  concluded/status/conclusion_date. A função do banco `submit_bulk_entry_draft` grava conclusion_date
  pela migração 20261117140000 (aplicada em 18/11/2026; o site ainda completa a data após o envio, por garantia).
  Teste: `tests/bulk-conclusion.browser.cjs` (390 e 1366).

## Seleção em massa na tela do grupo (regra permanente)

- `js/mass-select.js` (+ `css/mass-select.css`), chamado no openActivity (`decorateMassSelect`): barra
  acima da lista/cards com "Selecionar todos (N)" (só os visíveis), contagem, Shift + clique para
  intervalo, "✓ Concluir N" e "↺ Reabrir N" (só com Controle de Conclusão), "🗑 Excluir" e "Limpar".
  Com seleção, a barra gruda no topo ao rolar. Concluir pede a data (hoje por padrão, pode ir sem data),
  conclui junto os subitens abertos do item (auto_concluded, igual ao ✓ do card) e oferece Desfazer.
  Usa as caixinhas `.mass-sel` já existentes. Teste: `tests/mass-select.browser.cjs` (390 e 1366).
- Ligar/desligar o "📋 Controle de Conclusão" de um tipo de lançamento é configuração do grupo: fica só
  dentro de "✏️ Editar" (caixa `#s-ctrl-pend`), não como botão na barra da tela do grupo (pedido do
  usuário em 17/11/2026).

## PDFs: cabeçalho COMPACTO e layout escolhido pelo usuário (regra permanente, 19/11/2026)

- Nenhum PDF gasta meia folha no topo. Título, números (itens, concluídos, pendentes, atrasados…) e
  percentual ficam numa faixa fina (`drawCompactHeader` em js/pdf-records.js: ~11 mm, fichas baixas,
  barrinha de 1,2 mm). Cards de resumo têm no máximo ~8 mm de altura (número à esquerda, rótulo à direita):
  `drawKpis`, modulos.js, contas, licitações, extintores, poços, BCC, relatório por campo. Nada de faixa
  "ITENS DA ATIVIDADE" nem bloco grande de "Progresso geral" no fim (só uma linha fina). Vale para todo PDF novo.
- Janela "Opções do PDF" › 🧩 Layout do PDF (`js/pdf-layout.js` + `css/pdf-layout.css`): Orientação
  (Automática/Retrato/Paisagem), Formato (Blocos / Tabela = um campo por coluna), Blocos por linha (1–4) e
  Campos dentro do bloco (corridos ou 1–4 colunas), com miniatura da folha que muda na hora; a escolha fica
  lembrada por grupo (localStorage `pdf-layout:<grupo>`). Motor: `drawRecordsTable` (perRow → `drawRecordsGrid`,
  fieldCols → `recordLayout`). Na Tabela, colunas vazias saem e "Item / Descrição" tem largura garantida.
  Teste: `tests/pdf-layout.browser.cjs` (390 e 1366).

## Colunas e campos internos nunca aparecem (regra permanente, 19/11/2026)

- created_by, created_by_name, updated_by, updated_by_name, audit_*, sync_at, item_show_*, show_*, verba,
  documentacao, licitacao, ligações de cadastro: nunca viram coluna, card ou linha de PDF (a tabela da tela usa
  `isSystemKey` de js/record-fields.js). Verba / Origem da verba / Documentação / Licitação aparecem só com esses
  nomes e SÓ quando estão marcados na edição do grupo (`controlFields`); desmarcados = nunca aparecem, nem "0".

## Controle de Multas (Frota e Veículos, regra permanente, 19/11/2026)

- Grupo `controle-multas` (TRANSPORTES › Frota e Veículos, `extra_fields: {modulo:'frota', controle_multas:1}`),
  tela própria `js/controle-multas.js` + `css/controle-multas.css` (openActivity → `renderControleMultas`).
- O veículo vem SEMPRE do cadastro da frota (itens dos grupos de veículos; sem placa/0 km → identificado pelo
  chassi) e a SECRETARIA vem do cadastro do veículo ("Unidade Vinculada"/"Secretaria" ou o nome do grupo:
  VEÍCULOS DA EDUCAÇÃO → EDUCAÇÃO). Cada multa é um item do grupo: cadastro_id/cadastro_grupo do veículo, Placa,
  Veículo, Secretaria, Data da ocorrência, Hora, Vencimento (= deadline_date), Auto de infração, Órgão autuador,
  Infração, Gravidade, Pontos, Valor, Local, Condutor, Situação (Em aberto, Indicação de condutor, Em recurso,
  Paga, Cancelada), Data do pagamento, Valor pago, Observações. Paga/Cancelada = concluída (conclusion_date).
- Tela: fichas compactas (Em aberto, Vencidas, Vencem em 7 dias, Pagas no ano, Pontos no ano — clicáveis como
  filtro), busca (placa sem hífen, veículo, infração, auto, condutor), filtros por secretaria/situação/ano, abas
  📋 Multas · 🚗 Por veículo (ranking) · 🏛️ Por secretaria; linha fina com placa estilizada, selo da secretaria,
  "🚗 Ficha" (abre o cadastro), valor, prazo colorido (vencida/vence hoje/em N dias), ✓ Paga, ✏️, 🗑️ (lixeira).
- Lançar: escolher o veículo digitando placa/modelo/secretaria (mostra os dados do cadastro, a secretaria
  automática e o histórico de multas do veículo); infração da lista sugere gravidade, pontos e valor do CTB;
  mostra o valor com desconto (−20% até o vencimento, −40% pelo SNE); avisa auto de infração repetido; condutor
  com sugestões do cadastro de PESSOAS. No cadastro do veículo aparece "🔗 Aparece em CONTROLE DE MULTAS ×N".
- PDF paisagem, cabeçalho compacto, por secretaria com subtotal e total, vencidas em vermelho, colunas vazias
  saem. Busca do topo: gancho `multasReveal` + `data-multa-id`. Teste: `tests/controle-multas.browser.cjs`.

## Recebimento de Leite (CEDOCA, regra permanente, 19/11/2026)

- Grupo `cedoca-recebimento-leite` (CEDOCA, `extra_fields: {modulo:'atendimentos', controle_leite:1, produtores_grupo,
  leite_precos:{'AAAA-MM-1|2': preço}, leite_cotas:{…}}`), tela `js/controle-leite.js` + `css/controle-leite.css`
  (openActivity → `renderControleLeite`). Produtores vêm SEMPRE do cadastro PRODUTORES DE LEITE DE CABRA
  (`e370b0ca-…`, campos Nº, Referência / responsável, Chave PIX, Telefone, Localidade, Tipo de leite, Situação).
- Cada DIA de coleta é um item: `Data`, `Preço por litro`, `Resfriador (L)`, `leite_entregas {id do produtor: litros}`
  (chave interna, nunca vira coluna). Importados em 19/11/2026 da planilha "Planilha Recebimento Produtor NOV 2026":
  54 produtores, 26 dias (16–27/10 a R$ 3,51; novembro a R$ 3,69; 1ª quinz. NOV 16.034,5 L, cota 15.930).
- Tela: Semana (seg–dom) / Quinzena (1–15, 16–fim) / Mês com ‹ ›; fichas (litros + variação da média diária, valor,
  produtores que entregaram, média/dia, maior produtor), barra da cota, gráfico por dia; abas 📋 Planilha
  (produtor × dia; no mês, colunas por semana e por quinzena; clique na célula lança/corrige), 🏆 Por produtor
  (ranking, dias, média, %, "sem entregar há N dias"), 📅 Por dia, 🧾 Recibos. Lançar: lista dos ativos, Enter passa,
  total ao vivo, cadastrar produtor novo na hora; mesmo dia = corrige o lançamento existente. ⚙️ preço/cota por quinzena.
  PDF paisagem com cabeçalho compacto; recibos 2 por folha com PIX e assinaturas; "📋 Resumo" copia texto para WhatsApp.
  Teste: `tests/controle-leite.browser.cjs` (390 e 1366).

## Datas: o dia digitado é o dia mostrado, sempre (regra permanente do usuário, 17/11/2026)

- "A data que eu colocar e que estiver aparecendo na tela é a data que vai aparecer em tudo." Fuso
  horário NUNCA pode mudar o dia de uma data de calendário (conclusão, prazo, início, fim).
- No banco essas datas ficam como o dia à meia-noite UTC (convenção de todos os registros). Ao carregar,
  `calendarDate` (supabase_compat.js, em `mergeExtraFields`) converte para meio-dia local do mesmo dia, e
  `fmtD`/`dateLabel` também passam por ela; assim new Date()/toLocaleDateString e agrupamento por mês
  nunca voltam um dia em Recife (UTC-3). Gravar sempre só "AAAA-MM-DD" (sem hora/fuso) nesses campos.
  Tela/relatório novo que mostra data de calendário: usar fmtD/fmtDay ou `calendarDate` antes de `new Date`.
  Teste (navegador em America/Recife): `tests/calendar-dates.browser.cjs`.

## Formato de data: SEMPRE dd/mm/aaaa (regra do usuário, 23/11/2026)

- "Nunca mais mm/dd/aaaa", em tela, formulário, planilha, PDF e relatório. O `<input type="date">` nativo usa o idioma do
  NAVEGADOR (em inglês mostra mm/dd/yyyy), então `js/date-br.js` + `css/date-br.css` (carregados no index) põem em TODO
  campo date/datetime-local (inclusive os criados depois, via MutationObserver) uma caixa de texto dd/mm/aaaa com máscara,
  tecla H = hoje, colar data BR ou ISO e botão 📅 (showPicker do campo nativo). O campo nativo fica escondido no mesmo lugar
  e continua com o valor AAAA-MM-DD: código que lê/grava `.value`, eventos input/change e onchange="" funcionam igual.
  Data impossível (31/02) fica vermelha, avisa e volta ao valor anterior. Planilha de lote mostra datas em dd/mm/aaaa.
  Texto de data em tela/PDF: só `fmtD`/`toLocaleDateString('pt-BR')` — nunca toLocaleDateString() sem idioma nem ISO cru.
  Teste: `tests/date-br.browser.cjs` (roda com o navegador em inglês; 390 e 1366).

## Linhas finas e Concluídos por dia (regra permanente, 17/11/2026)

- Máximo de informação por tela: linhas de lançamento o mais finas possível em todo o site
  (`css/completed-compact.css`, carregado por último): item-row ~44px no computador, selo de pipa
  ("💧 Sem data de abastecimento") na mesma linha do nome (autoria.js põe dentro de `.item-name`).
  Nada de linha extra só para um selo; espaço lateral sobrando = colocar a informação na linha.
- Concluídos (mês aberto): linhas finas agrupadas pelo DIA da conclusão, mais recente primeiro, com
  cabeçalho "📅 04/11/2026 · QUA" + quantidade e rodapé "Total do dia … N lançamentos"; a data não se
  repete em cada linha. A busca do mês esconde dias vazios e mostra "X de N".
- Barra do mês em destaque (verde escuro, fixa ao rolar no computador), botão "← Meses" amarelo e
  grande. Breadcrumbs: Grupo › ✓ Concluídos › 📅 NOV-2026, e o Voltar sobe um nível por vez
  (mês → meses → Em andamento). `setNavLeaf` aceita `crumbs:[...]` (vários níveis) e `parentGo`.
  Toda sub-tela nova dentro de um grupo deve registrar seus níveis assim; nenhuma tela pai fica de fora.
  Teste: `tests/completed-days.browser.cjs` (390 e 1366).

## NUNCA espremer texto (regra permanente e absoluta, 18/11/2026)

- Texto nunca pode virar uma coluna fininha com letras empilhadas, em nenhuma largura (celular,
  tablet, notebook, monitor grande). Todo bloco de texto dentro de uma linha flex precisa de largura
  mínima garantida (`flex:1 1 260px; min-width:min(260px,100%)` no nome do lançamento) e a linha
  precisa de `flex-wrap:wrap`: sem espaço, os BOTÕES descem para a linha de baixo, o texto nunca encolhe.
  Nunca usar `min-width:0` sozinho em bloco de texto que divide a linha com botões/selos.
- Teste obrigatório: `tests/text-squeeze.browser.cjs` varre 12 larguras (360 a 1600px) em lista, cards,
  atendimento e concluídos e falha se algum texto tiver <70px com mais de 2 linhas ou nome <140px.
  Qualquer mudança de layout de linhas/cards deve passar nele.

## Controle de Contas › Relatório por secretaria (regra permanente, 18/11/2026)

- Aba "📑 Relatório por secretaria" (`js/contas-relatorio.js` + `css/contas-relatorio.css`): faixa da
  SECRETARIA (campo "Unidade Vinculada" do local; sem ele, o nome da categoria) › linha título do LOCAL
  com Conta contrato, Relógio e distrito › linhas recuadas por mês (Mês/Ano, tipo/leitura/consumo só se
  houver dado, vencimento, pagamento, valor, situação colorida, observações) › total do local › total da
  secretaria; resumo geral no topo; locais sem conta no período listados no fim de cada secretaria.
  Filtros na própria aba: Ano (padrão = mais recente), Tipo (padrão Luz), Secretaria; respeita a busca e
  Pago/Pendente do topo. "📄 Gerar PDF deste relatório" gera o PDF paisagem com a MESMA estrutura,
  cabeçalho com logo, "Página X de Y". Teste: `tests/contas-relatorio.browser.cjs` (390 e 1366).
- Mês com várias contas no mesmo local: linha pai "🗓️ FEV/2025 · N contas no mês", contas recuadas (↳) e
  "Total de FEV/2025" embaixo (tela e PDF). Aba "🏢 Cadastro dos locais": um local por linha agrupado por
  secretaria, com Conta contrato, Relógio/medidor, Endereço, Distrito, Prédio do município e demais
  campos (grafias diferentes do mesmo campo unificadas; flags internas ocultas), "não informado" em
  vermelho quando falta conta contrato, contas lançadas (quantidade + última) e PDF com a mesma estrutura. Desde 19/11/2026 em BLOCOS COMPACTOS
  (estilo do PDF dos cadastros): número, nome do local e, embaixo, "RÓTULO: valor" corrido; PDF usa o mesmo
  motor de blocos e o último layout escolhido.

## Cadastro único ↔ lançamentos (regra permanente, 18/11/2026)

- "Tudo que for cadastro fica num local de cadastros; lançamentos e relatórios ficam em outro local,
  puxando desses cadastros." Estabelecimentos: ADMINISTRAÇÃO › Cadastros (PRÉDIOS E LOCAIS PÚBLICOS
  `cad-predios-locais-publicos`, EQUIPAMENTOS DA EDUCAÇÃO, EQUIPAMENTOS DE SAÚDE, CEMITÉRIOS). Veículos e
  máquinas: grupos da Frota por secretaria (VEÍCULOS DA EDUCAÇÃO, DA ASSISTÊNCIA SOCIAL, DA ADMINISTRAÇÃO,
  DA SAÚDE `cad-veiculos-saude`, DA AGRICULTURA, GABINETE, MULHER, INFRAESTRUTURA, CEDOCA).
- Ligação nos dois sentidos em `extra_fields`: registro do controle (local do Controle de Contas, veículo do
  SEGUROS) → `cadastro_id` + `cadastro_grupo` (+ "Outro nome" = nome antigo); item do cadastro →
  `contas_local_id`. Resumos sem estabelecimento (OUTROS, ILUMINAÇÃO PÚBLICA, POÇOS…) → `agrupador: true`.
  Essas chaves são internas: nunca aparecem em tabela/card/PDF (`record-fields.js`, `isInternal` do index).
- O CADASTRO É O CORAÇÃO (regra do usuário, 19/11/2026): todo cadastro (prédio, local, escola, veículo,
  trator, caminhão, pessoa…) guarda TODAS as informações daquela coisa, sem faltar nada; Controle de Contas,
  Seguros, multas e qualquer controle PUXAM de lá. Em 19/11/2026 todos os campos preenchidos dos locais e
  veículos ligados foram copiados para os cadastros (conta contrato, relógio, distrito, prédio do município…)
  e cada grupo de cadastro ganhou os modelos de campo (field_templates) que faltavam — assim os campos
  aparecem no formulário, na tabela e na janela do PDF. Salvar um local no controle grava tudo também no
  cadastro (`_ccSyncCadastro`); a janela do local mostra os dados do cadastro.
- `js/cadastro-links.js`: `hydrate(S)` roda no `loadData`; o nome exibido no controle é o do cadastro
  (veículo: "ÔNIBUS - PGG7965"); `fields(rec)` = todos os campos do CADASTRO primeiro + os do controle
  só no que o cadastro não tiver (renovação de apólice e conta contrato gravam nos dois). Ligações ficam em WeakMap (`cad`, `linked`, `ownName`),
  nunca como propriedade do registro (viraria coluna nas tabelas).
- Controle de Contas/Seguros: ligados com selo "🔗 cadastro"; não ligados/resumos com 📦 no fim e, no
  relatório, no bloco "📦 CONTAS SEM ESTABELECIMENTO CADASTRADO". "Novo local/veículo" oferece "Puxar do
  cadastro" (só os ainda sem ligação); sem escolha, cria também no cadastro (sem duplicar: mesmo nome ou
  mesma placa reaproveita). Renomear no controle renomeia o cadastro; conta contrato e renovação de apólice
  gravam nos dois. Reconciliação de 18/11/2026: 156 locais + 44 veículos ligados, 0 duplicados criados.
- PESSOAS (`cad-pessoas`, ADMINISTRAÇÃO › Cadastros): SÓ SERVIDORES EFETIVOS E COMISSIONADOS (regra do
  usuário, 19/11/2026: "as pessoas normais na cidade não entram em cadastro"). Fonte = `pms_pessoas_fontes()`:
  CONTROLE DE EMPREGOS / VEREADORES › itens "FOLHA OFICIAL - …" com Vínculo = 1 (efetivos e cargos CC/AP) e
  vigias com vínculo EFETIVO/COMISSIONADO. BCCS, contratados por secretaria, taxistas e beneficiários NÃO entram.
  Migração 20261118180000 aplicada em 19/11/2026: 1.374 fichas, 1.400 registros ligados. Vínculo 2 (23/11/2026, migração
  20261123230000): são os 20 SEGUNDOS vínculos de servidores que já têm Vínculo 1 (acúmulo de cargo) — entram como fonte e
  ficam ligados à MESMA ficha (0 fichas novas, 20 registros ligados). Mesma
  pessoa = mesmo CPF ou, sem CPF, mesmo nome (`pms_nome_chave`: sem acento/parênteses). Na ficha só entram
  identificação e contato (CPF, RG, NIS, CNH, telefone, endereço, localidade); salário, função, indicação ficam
  só na lista de origem. `pms_pessoas_sync()` (migração 20261118170000) é idempotente, não dispara WhatsApp e
  roda todo dia 03:10 (pg_cron `pessoas-sync`): pessoa nova lançada numa lista ganha ficha sozinha. Lista nova de
  pessoas = acrescentar uma linha em `fontes` da função. Primeira execução: 1887 fichas, 2353 registros ligados.
- Telas: `decorateCadastroLinks` (no openActivity + MutationObserver) põe na linha do nome "🔗 Aparece em"
  (grupos onde o cadastro é usado, ×N) nos cadastros e "👤/🏢/🚗 Ficha no cadastro" nos registros ligados;
  clique usa `revealRecord`. Só mostra grupos que o usuário pode ver (dados do banco já filtrados + userCanGroup).
- NÃO ligar solicitantes de demandas (água de pipa, saneamento, retro etc.) ao cadastro de PESSOAS: o
  usuário recusou explicitamente em 18/11/2026. O cadastro de pessoas vale só para as listas de pessoas.
- Testes: `tests/contas-relatorio.browser.cjs` e `tests/cadastro-links.browser.cjs` (390 e 1366).

## Planilha de lote: topo ultracompacto (regra do usuário, 23/11/2026, 20h40)

- O topo da "Planilha de lançamentos" ocupa no máximo ~100 px no computador (antes ~380): sem o cabeçalho genérico do modal,
  uma FAIXA DE IDENTIDADE (← Lotes · caminho Secretaria › Grupo · título do lote editável no próprio lugar · DESTINO
  com o seletor · bolinha de "Salvo/pendente" · ×) e uma RÉGUA DE FERRAMENTAS agrupada por intenção (LINHAS ＋10 ＋25 #
  [popover Adicionar/Total] · Copiar Colar Repetir Limpar · ✓ Concluir · ⚙️ Colunas · contadores · ⌨ atalhos em popover).
  O texto de ajuda fixo saiu da tela (está no ⌨). `css/bulk-compact.css`; teste `tests/bulk-topo-viewer.browser.cjs`.

## Visualizador de imagens (regra do usuário, 23/11/2026)

- Toda foto aberta (miniatura do lançamento → `openGal`, `openLb` em qualquer tela) abre no visualizador imersivo
  (`js/image-viewer.js` + `css/image-viewer.css`): tela inteira com a foto no MAIOR tamanho possível (amplia até encostar
  na borda), fundo "ambilight" com a própria foto desfocada, contador "2 / 5", setas ‹ ›, miniaturas embaixo, ← → no
  teclado, deslizar para trocar no celular; zoom pela roda do mouse (ancorado no cursor), botões − 100% +, duplo
  clique/toque, pinça com 2 dedos, arrastar para mover; girar ⟳ e abrir original ↗. Várias fotos do mesmo lançamento
  sempre navegáveis. `openGal` vai direto para o visualizador (sem a janelinha intermediária). API:
  `window.openImageViewer(lista, índice, título)`.

## Importação e-mail mulher@sertania.pe.gov.br (25/11/2026)
- Grupo MULHERES CADASTRADAS (7665247b-…): 77 fichas (ids `mu…`) + 95 ocorrências (ids `mo…`), created_by_name 'Sistema / importação e-mail', feito com `pms.whatsapp_off`.
- Fonte: decisões MPU (TJPE 2ª Vara/custódia Arcoverde), ofícios DEPOL 158ª, CREAS/CRAS/hospitais/MPPE/Ligue 180/Disque Denúncia. Cada ocorrência traz resumo, nomes dos anexos e link do e-mail (`#all/<idHex>`).
- PDFs NÃO foram subidos: o bucket de imagens é público e os documentos têm segredo de justiça. Se quiser anexar, criar bucket privado + URL assinada.
- Não cadastrados: casos de criança/homem (Maysa — Conselho Tutelar; José Levi), NF MPPE 02276.000.168/2025 (vítima não nomeada no e-mail), denúncia 229.7.2026 (Caruaru, sem vítima), e-mails administrativos. E-mail 19d1f8dd "Justiça Federal" de is-an-engineer.com é PHISHING.
- Reimportar sem duplicar: inserts com `not exists` por nome (fichas) e por item+descrição (ocorrências).

## 🚨 E-mail urgente da mulher@ entra sozinho no site (Ricardo, 19/12/2026)
- Pedido dele: "se chegou um e-mail novo que é pra lançar, tem que lançar imediatamente sem autorização"; e "desde que não
  atrapalhe a forma de visualizar cada lançamento". Nada de aprovação por e-mail nem passagem pelo Claude.
- Fluxo: Google Apps Script na própria conta mulher@ (`tools/mulher-email-entrada.gs`, gatilho a cada 1 min, busca
  `in:inbox newer_than:3d -from:me`, SÓ LÊ) → função `mulher-email-entrada` (verify_jwt false, auth própria) → RPC
  `pms_mulher_email_gravar` (service_role, uma transação) → anexos PDF/JPG/PNG/WEBP no cofre `anexos` ligados à ocorrência.
- Segurança sem chave colada: `instalar()` gera um segredo no script e registra com o token Google da conta (a função confere
  no `oauth2.googleapis.com/tokeninfo` que é mulher@sertania.pe.gov.br) e guarda só o sha256 em `mulher_email_config`.
  Rodar `instalar` de novo troca o segredo; `desligar` tira o gatilho; `mulher_email_config.ligado=false` pausa pelo banco.
- Regras (`supabase/functions/mulher-email-entrada/regras.ts`, teste `tests/mulher-email-entrada.test.mjs`): relevante =
  remetente oficial (tjpe/mppe/pc.pe/sds/defensoria) OU órgão da rede + assunto de violência; fora: cursos, convites,
  "acuso recebimento", a própria caixa. Ficha certa só por CPF válido igual ou nome completo (3+ palavras) igual, e só se
  der UMA; caso de criança/adolescente nunca junta sozinho. Senão: ficha nova "A CONFERIR · <ORIGEM> · dd/mm hh:mm"
  (sem nome no título) no topo (order_num mínimo − 1), ícone 🚨.
- Marcas: `extra_fields._urgente_conferir` (ficha e ocorrência), `_email_auto` (ficha provisória), `_email_msg_id` e
  `_email_origem` (ocorrência). Nunca duplica: `mulher_email_entrada.msg_id` + link `#all/<id>` da rotina antiga.
- Tela (`js/secretaria-mulher.js`, `js/mulher-home.js`): faixa vermelha "🚨 N e-mails urgentes para conferir" (filtro),
  fichas urgentes primeiro com selo, caixa 🚨 no topo da ficha com ✔ Conferido e 🔗 Juntar à ficha dela (move as
  ocorrências e manda a provisória para a lixeira), selo e botão 📎 do anexo na ocorrência, aviso vermelho na Casa Lilás.
  Ficha sem e-mail urgente fica exatamente como era. Pepe: tela `mulherEmail` (site e Telegram).
- Logs da função: só situação, origem e nº de anexos. Nunca conteúdo do e-mail.

## FRASES das secretarias (25/11/2026)
- "Abraço Social", "Roça Viva", "Coração da Gestão"… (nome do mundo em `js/universo.js`) são editáveis ou removíveis por secretaria: Personalizar → "✏️ Frases das secretarias" (`uvFrases` em `js/blocos.js`, só admin).
- Gravado em app_settings 'blocos'.value.frases[NOME NORMALIZADO] = {nome, lema}; nome '' = sem frase. `mundoDe()` aplica e expõe `m.rotulo` (frase ou nome da secretaria) para frases como "Espaços de …". Escritas de blocos preservam `frases` e vice-versa.

## PDF da ficha da Mulher (26/11/2026)
- `mulherPdf` mostra TODOS os campos do cadastro (FICHA) em 4 cartões coloridos, mesmo vazios: vazio = linha pontilhada para preencher à mão; opções curtas = ○/●; listas (multi) = ☐/☑. Topo com 4 sinais (situação, medida, nº ocorrências, último registro); linha do tempo com título em negrito. Logo respeita a proporção (w/h do loadB64). Meta: caber em 1 página.
- 26/11/2026: dados cadastrais das 77 fichas completados a partir dos documentos (BOE/INFOPOL "Envolvidos", termos de declaração, imagens de qualificação dos e-mails do TJPE, relatórios CREAS/CRAS/hospital). Merge com `novo || extra_fields` (o que já existia na ficha prevalece). Renomeadas: GILVANEIDE → GILVANEIDE DOS SANTOS SILVA, MARIA DO CARMO (idosa) → MARIA DO CARMO CARDOSO RIBEIRO, MARIA CRISTINA GALINDO VAZ → CRISTINA GALINDO VAZ VERAS DE QUEIROZ.


## Regra permanente de usabilidade (30/11/2026)

Antes de entregar qualquer tela, relatório, PDF ou site (aqui, no sistema da PBA ou em qualquer projeto), pergunte a si mesmo: **"Está fácil de entender? Uma pessoa que olha pela primeira vez entende o que fazer?"** Se não for um sim claro, simplifique antes de publicar. Sempre com neuroarquitetura (padrão-ouro Casa Lilás).

### Conceitos permanentes do Ricardo (valem para todos os projetos)

- Relatórios sempre em **duas versões caprichadas: visual na web e PDF**.
- Ao importar dados, **criar na interface tudo o que for preciso** (combobox com busca, cadastros, filtros) para ficar no padrão.
- Quando houver muitos lançamentos, oferecer **lançamento em lote** (vários de uma vez, inclusive com valores diferentes por linha; colar da planilha).
- **Logomarca dos relatórios escolhida numa lista**; uma é a padrão e vale **daquele momento em diante** (trocar muda só dali para a frente, com histórico).
- Datas em dd/mm/aaaa, contraste AA, botão Voltar e trilha sempre visíveis.
- **Tabelas de lançamento sempre como o Excel** (01/12/2026): setas, Enter desce, Shift/arrastar seleciona, Ctrl+C/Ctrl+V (até do Excel), Ctrl+D repete o de cima, Delete limpa, ⧉ duplicar e ✕ remover por linha; ↓/Enter criam linhas sem o cursor fugir para o menu; datas dd/mm/aaaa e hora 24h mesmo com o navegador em inglês. Referência pronta: `pbatransportes/sys/js/planilha-excel.js`.
- **PDFs sempre no padrão do PDF de areia da PBA** (01/12/2026): fácil de entender à primeira vista, topo compacto,
  cartões de números, cores com significado, tabelas limpas, bonito e produtivo.
- **Rodapé de TODO PDF = quem presta o serviço** (01/12/2026): logomarca pequena + PREFEITURA MUNICIPAL DE SERTÂNIA ·
  SECRETARIA + CNPJ 11.358.116/0001-13 · endereço · telefone · site + "Página X de Y" e data de emissão.
  Central: `js/pdf-rodape.js` → `window.pdfRodape.todas(doc, {y|h, cor, secretaria, texto})`, chamado logo ANTES do
  `doc.save` (pinta a faixa inteira do rodapé, substituindo o rodapé antigo). Secretaria: passada pela tela ou
  descoberta pela trilha (`.nav-trail`). PDF novo: SEMPRE chamar `pdfRodape.todas` antes de salvar. Dados da
  Prefeitura em `D` dentro do arquivo (fonte: Receita Federal/PNCP e site da prefeitura).
- **PDF separa SEMPRE o que já foi feito do que falta** (regra do Ricardo, 01/12/2026 — pedido da chefe para as caixas
  d'água; a prefeita lê esses relatórios): `js/demand-pdf.js` abre com UMA FRASE da situação ("Dos 9 pedidos, 3 já foram
  atendidos e 6 ainda aguardam…"), barra verde/âmbar, fichas Pedidos · Atendidos · Aguardando · Urgentes · Atrasados e
  depois duas listas com faixa própria: ✔ JÁ ATENDIDOS (verde, com data) e ⏱ AINDA NÃO ATENDIDOS (âmbar, em folha nova
  quando há as duas, urgentes e mais antigos primeiro, cada pedido com "Pedido em dd/mm/aaaa · aguarda há N dias").
  Numeração recomeça em cada lista; selos redundantes saem. Todo relatório novo com situação (feito × pendente) segue
  isso: ser entendido em 5 segundos por quem nunca viu o sistema.

## Secretaria da Mulher — medida protetiva (regra permanente)
- Cada ficha destaca: nº do processo, data da concessão, prazo/validade ("Medida válida até", calculada a partir do prazo), distância mínima (m), tornozeleira (Determinada/Concedida/Instalada-entregue) e PR/UPR da vítima (Determinado/Concedido/Entregue) — múltipla escolha.
- Alerta de vencimento: ≤45 dias verde, ≤30 amarelo, ≤15 vermelho, vencida cinza — na lista, na ficha web, na Casa Lilás e na faixa "MEDIDA PROTETIVA" do PDF (`mulherMedidaAlerta`).
- Nunca inventar validade: sem prazo na decisão, deixar em branco.

## Necessidades especiais nos lançamentos (regra do usuário, 07/12/2026)
- Pergunta "Existe alguma necessidade especial?" no formulário do item/subitem: ✋ NÃO · 🛏️ PESSOA ACAMADA · 🧓 IDOSO ·
  ✍️ OUTROS (ESPECIFICAR) (múltipla escolha; "Outros" exige descrição). `js/pipa-necessidades.js` + `css/pipa-necessidades.css`.
- Gravado em `extra_fields.pipa_necessidades` (['acamado','idoso','outros']) + `pipa_necessidade_outros` (prefixo interno pipa_).
- Ligado por padrão em todo grupo de água de pipa (nome com "pipa", inclusive o CADASTRO RESERVA do Gabinete) e opcional em
  QUALQUER grupo: ⚙️ Mais › 🫶 Ligar/Desligar necessidades especiais ou ✏️ Editar grupo (`extra_fields.necessidades_especiais`
  true/false; `groupHasNeeds`). Desligar só tira a pergunta; os dados ficam guardados.
- Aviso: selo rosa "🫶 NECESSIDADE ESPECIAL · 🛏️ PESSOA ACAMADA…" junto do nome do card/linha (autoria.js) e faixa lateral rosa;
  fichinha "🫶 N com necessidade especial" no painel do pipa (ou faixa própria) que filtra só esses; linha no popup/lista do
  mapa; campo "Necessidade especial" na tela e no PDF (`controlFields`). Cor de CUIDADO rosa/lilás (não é erro).
  Testes: `tests/pipa-necessidades.test.mjs` e `tests/pipa-necessidades.browser.cjs`.

## Controle de Contas fácil: lançar e procurar (pedido do Ricardo, 12/12/2026)
"Super fácil e super simples para qualquer pessoa entender". Código em `js/contas-facil.js` + `css/contas-facil.css` (carregados logo depois de `js/controle-contas.js` / `css/contas-neuro.css`).
- **＋ Lançar conta** (botão verde no topo de todas as abas; `ccOpenLancamentoModal` agora abre o mesmo formulário via `ccLancar`): passos numerados (local com busca → tipo em botões → mês + valor → vencimento + "já foi paga?"), sugestões pelo histórico do local (tipo mais comum, mês seguinte ao último, dia de vencimento de costume, última conta e média), valor no formato brasileiro (1.234,56), mês aceita 12/2026, dez 2026, 122026…, aviso de conta repetida (mesmo local+tipo+mês) e de valor fora do normal, "Salvar e lançar outra", "Desfazer" no aviso, "Mais detalhes" (leitura, consumo kWh/m³ em `consumo_m3` para Água, nº da fatura, inscrição, fornecedor, observação) e **📋 Várias de uma vez** (colar linhas da planilha: Local · Tipo · Mês · Valor · Vencimento · Pago; acha o local pelo nome ou conta contrato; repetidas vêm desmarcadas).
- **🔎 Procurar contas** (2ª aba e porta na Visão geral): uma lista só, a busca do topo acha por local, conta contrato, inscrição, nº da fatura, fornecedor, valor (15,15), mês (dez 2026), secretaria, situação e observação; fichas A pagar / Vencidas / Pagas e por tipo, filtros de secretaria, mês e ordem, grupos por mês com totais, ações ✓ Pagar · ✏️ Editar · 📍 No local, PDF do que está na tela (`ccProcurarPdf`).
- Testes: `tests/contas-facil.test.cjs` (peças puras + aba) e `tests/contas-facil.browser.cjs` (fluxo real, 360–1920px, contraste) — rodam no CI.

## Site fácil: botões com nome e cor de intenção (pedido do Ricardo, 12/12/2026)
- `js/site-facil.js` decora os botões de linha (`button.card-btn`) e o Excluir dos formulários: dá dica (title), aria-label e cor pela intenção — ✓ Concluir verde com texto, ↺ Reabrir âmbar, 🗑️ excluir em contorno vermelho (nunca bloco vermelho cheio), duplicar neutro. Botão novo de linha: use os mesmos `onclick` (toggleDone, deleteItem, duplicarItem, openItemModal) que ele já reconhece, ou acrescente a regra em `RULES`.
- `css/site-facil.css` (antes do contrast-guard): Desfazer/Refazer só aparecem quando há o que desfazer; rodapé dos formulários (Salvar/Cancelar/Excluir) fica fixo embaixo e o Salvar repetido do topo some; estado vazio dos módulos explica o próximo passo; "Excluir selecionados" só aparece com grupos e fica apagado até marcar algum.
- Textos dos formulários em linguagem do dia a dia ("Cor do card", "Ícone do card"). Não volte a usar rótulos técnicos.
- Celular e tablet (o site é muito usado no celular): conferir sempre em 360, 390, 768 e 1024px. No tablet deitado (961–1280px) o cabeçalho encolhe a busca e esconde o nome do usuário para o Sair caber; no tablet (621–1099px) a linha do lançamento mostra o nome em cima e situação + botões juntos embaixo. Nada pode passar da largura da tela.

## CEDOCA = leite de cabra (correção do Ricardo, 12/12/2026)
- O CEDOCA é um centro de produção de leite de cabra e derivados, não de crianças/juventude. Ícone de cabra 🐐 (pedido dele: "Eu quero um ícone de cabra"), ilustração "leite" (garrafa de leite e queijo) e ícone de cabra `goat` no painel. Os balões (🎈 "Ninho de Sonhos") ficam só para nomes com CRIANÇA/ADOLESC/JUVENTUDE. A Secretaria da Mulher tem ícone próprio no painel (coração lilás).

## Robozinho "PRECISA DE AJUDA?" (pedido do Ricardo, 12/12/2026)
- `js/ajuda-robo.js` + `css/ajuda-robo.css`: robô flutuante (canto de baixo, acima do rodapé) em todas as telas com alguém logado. O clique abre a tela própria do assistente (tela cheia no celular, abas "Conversa" e "Ir direto para" até 860px).
- Grátis e local: nada de serviço pago de IA, nada gravado no banco. Respostas em `ENTRIES` (passos curtos + "Mostrar onde fica", que destaca o botão real na tela). Busca sem acento e com sinônimos (`SIN`). Voz pelo próprio navegador, quando existir.
- Só mostra o que o usuário pode abrir: cada resposta tem `pode()`, e "Ir direto para" usa `userCanSeeSecretaria`, `userCan`, `userCanGroup`, `S.isAdmin`, `S.canViewTrash`.
- Ao criar um botão ou tela nova importante, acrescente a resposta em `ENTRIES` e, se fizer sentido, a dica em `TIPS`.
- Toda frase recebe resposta (regra do Ricardo: ninguém pode se sentir abandonado). `reply()` responde conversa curta (oi, obrigado, ajuda), "solicitação/pedido de X" (abre o grupo X e destaca ＋ Criar item), lugares por parte do nome (`PLACE_SYN` para palavras do dia a dia, ex.: lâmpada → luminárias) e, sem resposta, sempre oferece "Procurar nos lançamentos" e os gestos. Erros caem numa resposta amigável. Envio vazio mostra o aviso `.ajr-ask-hint`.
- `.ajr-body` precisa de `grid-template-rows:minmax(0,1fr)` e `.ajr-chat` de `min-height:0`: sem isso a conversa cresce para fora da tela e parece que o envio não fez nada (erro real de 12/12/2026). O teste toca na setinha e confere que a resposta aparece.
- O robô some (`.ajr-off`) quando há modal, busca, menu do celular ou outra janela por cima.
- Tela de chat (13/12/2026): cabeçalho "Pepe · Online" (13/12: o robô se chama Pepe, mesmo nome do bot do Telegram), a 1ª mensagem dá bom dia, pergunta o que a pessoa deseja e oferece relatório, com respostas rápidas em botões (`gestos()` → `.ajr-quick`) e exemplos com os grupos da pessoa (`.ajr-ex`). Barra fixa `.ajr-suggest` acima da caixa de texto (Relatório, Buscar, Ir para, Dicas, Começo). "Ir para" troca a conversa pela lista (`data-tab="ir"`), com "← Voltar à conversa". Sem abas e sem faixa "Você está em" (vai na 1ª mensagem).
- Resultados sempre em cartão destacado: `res(ic, rótulo, título, corpo, tom)` → `.ajr-res` com faixa colorida (`--tone`). Lugares achados têm "Abrir ➜" cheio e, nos grupos, "📊 Relatório" (`data-rel="grupo"`).
- Relatórios no chat: `js/ajuda-relatorio.js` (módulo). Lê a frase com `js/bot-periodo.js`, que é GERADO de `supabase/functions/telegram-bot/periodo.ts` por `node tools/robo-periodo.mjs` (mudou o periodo.ts do bot? rode o script; `tests/robo-periodo.test.mjs` falha se ficar velho). "Como gerar o PDF" continua indo para a ajuda; "relatório de X", "pendentes de X em novembro", "quantos…", "X deste mês" viram relatório. Mostra números grandes, barra, os mais antigos aguardando e os últimos concluídos; com PDF na frase (ou no botão) gera o PDF do PRÓPRIO site (`gerarPdfDemanda` para atendimentos, `gerarPdf` para os demais, com `{scope, pickIds, filters, filterLabel}`), troca `jspdf.jsPDF` só durante a geração para pegar o arquivo em vez de baixar, e entrega no chat (Abrir, Baixar, Compartilhar). Não mude os geradores para isso. Contas vão para a tela de Contas. Acesso: só `ajudaRobo._acesso()` (os mesmos grupos de "Ir para", sem módulos especiais).
- Teste: `tests/ajuda-robo.browser.cjs` (390, 768 e 1366), inclusive o PDF real no chat, e `tests/robo-periodo.test.mjs`.

## Backup semanal no Dropbox (13/12/2026)

- `.github/workflows/backup-dropbox.yml` + `tools/backup/`: banco (supabase db dump: papéis, estrutura, dados),
  fotos e anexos (buckets públicos e privados, via função backup-arquivos) e código vão para o Dropbox do usuário (app folder, pasta AAAA-MM-DD, 8 cópias).
  Depois o fluxo baixa o banco do Dropbox, restaura num Supabase local e confere linhas por tabela.
- Guia completo e restauração: `docs/BACKUP.md`. Segredos só em GitHub Actions secrets; repo público, então
  o log não pode mostrar dados, nomes de arquivos ou segredos.

## 📎 Anexos (PDF ou imagem) em qualquer lançamento (pedido do Ricardo, 13/12/2026)
- Código: `js/anexos.js` + `css/anexos.css` (carrega depois de `js/contas-facil.js`). Não mexa em `js/contas-facil.js` para isso: o bot do Telegram empacota aquele arquivo e o teste do pacote falha.
- Banco: `public.anexos` (1 linha por arquivo; `path` = `<atividade_id>/<aaaa>/<mm>/<uuid>.<ext>`; `sha256` único por espaço, então o mesmo arquivo nunca é guardado duas vezes) e `public.anexo_links` (`entidade` = conta|item|subitem, `entidade_id`, `anexo_id`, `pagina` opcional). Um PDF de fatura agrupada = 1 arquivo e N ligações.
- Segurança: bucket privado `anexos` (10 MB, PDF/JPG/PNG/WEBP); RLS e Storage exigem `atividade_id`/1ª pasta em `pms_my_group_ids()`; ligação só para lançamento do mesmo espaço (`anexo_espaco_do_lancamento`). Ver/baixar só por link assinado de 10 min.
- Todo acesso ao armazenamento passa por `window.anexosCofre` (enviar / link / apagar). Para mudar para outro serviço (ex.: Cloudflare R2, 10 GB grátis) troque só esse objeto e copie os arquivos.
- Fotos são diminuídas no aparelho (1600 px, JPEG 0,72). Admin recebe aviso no site, 1 vez por dia, quando o armazenamento passa de 70% do plano grátis.
- Novo tipo de lançamento: acrescente a entidade no CHECK de `anexo_links` e em `anexo_espaco_do_lancamento`, ponha `${window.anexoSlot?window.anexoSlot('<entidade>',id):''}` no cartão e embrulhe o salvar com o mesmo padrão de `embrulharSalvar`.
- Testes: `tests/anexos.test.cjs` e `tests/anexos.browser.cjs`.

## 🗃️ Fichas dos locais (pedido do Ricardo, 17/12/2026)
- Controle de Contas › aba **🗃️ Fichas dos locais** (também em "Mais ferramentas"): cada prédio numa tabelinha, com o relógio da Celpe e o hidrômetro da Compesa no alto (sempre aparecem, mesmo "não informado") e, embaixo, TODAS as informações do cadastro dele. Campo novo no cadastro entra sozinho.
- Tudo em `js/fichas-locais.js` (dados, leitura do pedido e PDF), sem nada de tela: o site (`ccFichasHtml` em `js/contas-relatorio.js`), o Pepe do site (`fichasRel`) e o do Telegram (`fichas.ts`, `pdfFichasDoSite`) usam o mesmo arquivo. Filtros: quais locais (todos, com Celpe, com Compesa, falta Celpe, falta Compesa), secretaria, busca e formato (uma tabelinha por local ou tabela corrida).
- No Telegram, telefone, e-mail e documento pessoal não saem (`comoFicha`), como nos demais relatórios do bot; no site saem.
- Testes: `tests/fichas-locais.test.mjs` e `tests/fichas-locais.browser.cjs` (390 e 1366).
- **"Tudo sobre um lugar" (Ricardo, 17/12/2026):** "Bom dia Pepe, me dê aí todas as informações do cedoca" traz a ficha, o resumo das contas e as áreas da secretaria com esse nome (`tudoSobre` no bot; `fichasRel` no site). As palavras que ativam e os apelidos dos lugares (abatedouro → matadouro, postinho → USF) ficam em `js/pepe-palavras.js`: jeito novo de falar se acrescenta lá, e vale nos dois Pepes. Só ativa quando existe mesmo um local ou secretaria com o nome; senão o pedido segue o caminho normal.

## 📊 Relatório completo de contas (pedido do Ricardo, 23/12/2026)
> "Relatório completo visual web e PDF de todas as contas pagas e a pagar, organizado por secretaria e por prédios/lugares, separados por ano; por padrão o ano em que estamos. Resumo completo na parte superior e depois o detalhado. Organização extrema."
- Tudo (dados, leitura do pedido e PDF) em `js/contas-completo.js`, sem nada de tela: a aba do site (`ccCompletoHtml`/`ccCompletoPdf` em `js/contas-relatorio.js` + `css/contas-completo.css`), o Pepe do site (`completoRel` em `js/ajuda-relatorio.js`) e o do Telegram (`completo.ts` + `pdfCompletoDoSite` em `site.ts`, pacote `site-pdf.js`) usam o mesmo arquivo. Mudou o arquivo? `node tools/bot-pdf-site.mjs` e publique a função telegram-bot.
- Onde fica: Controle de Contas › botão **📊 Relatório completo** no topo da tela simples, porta em 🧰 Mais ferramentas e aba na tela completa (`ccSetModo(secId,'completo')`; `ccPdfDaAba` gera o PDF dele).
- Organização (igual na tela e no PDF, numerada): resumo (situação numa frase, fichas, barra do pago) · 1 Por secretaria (peso no total) · 2 Por tipo · 3 Mês a mês (colunas pago/a pagar/vencido) · 4 A pagar e vencidas (vencidas primeiro, da mais antiga) · 5 Os 10 prédios que mais gastaram · 6 Detalhe: SECRETARIA › PRÉDIO (conta contrato, relógio, matrícula, lugar) › uma linha por tipo com os 12 meses (cor = situação) › total do prédio › total da secretaria; prédios sem conta no fim de cada secretaria; TOTAL GERAL mês a mês.
- Secretaria = "Unidade Vinculada" do cadastro (ou do registro do controle); sem ela, a categoria. Ano = do mês de referência (`mes_ano`), sem ele o do vencimento; padrão = ano de hoje. Filtros: ano, secretaria, tipo, situação (pagas/a pagar/vencidas); no Pepe também prédio ou lugar pelo nome. Topo do PDF mostra "Filtros aplicados".
- Pepe: "relatório completo das contas", "relatório geral das contas pagas e a pagar de 2025 da saúde em PDF". "Contas pagas e a pagar de Henrique Dias" (lugar dito, sem completo/geral) continua no relatório de contas de sempre. Testes: `tests/contas-completo.test.mjs` e `tests/contas-completo.browser.cjs` (390 e 1366).


### 🧭 Organização extrema em TODO o Controle de contas (Ricardo, 23/12/2026 — regra permanente)
"tem que ser organizado organizado organizado": vale para **todas as telas e todos os relatórios/PDFs** do Controle de contas.
- **Coluna Tipo de conta sempre** (água, luz, telefone, aluguel…), na tela e no PDF. O Relatório por secretaria não escolhe mais "Luz" sozinho: abre com todos os tipos.
- **Ano, secretaria e local nos cabeçalhos**: título e subtítulo do PDF ("Filtros aplicados: …" com os nomes da barra), faixa de cada secretaria
  *dentro do cabeçalho da tabela* (repete em toda página) e "Continuação · LOCAL: …" quando um local vira a página.
- **📄 PDF no topo** de todas as abas (`.ccn-pdf-top`, vermelho, ao lado do ＋ Lançar conta) e no Início simples (`.cs-pdf-top`).
- **Filtros de tudo, uma barra só** (`js/contas-filtros.js` → `window.ccFiltros`): ano (abre no atual ou no último com conta), mês, De/Até (pelo vencimento),
  secretaria, **local ou grupo de unidades** (`f:USF` = todas as USF, cada uma separada com seus tipos; grupos = `contasCompleto.familias`), tipo e situação
  (pagas / a pagar / vencidas). Toda aba lê `ccFiltros.ler(secId)` / `extra(secId)`; o PDF de cada aba sai com os mesmos filtros.
- **Nada de fichas soltas no topo**: Visão geral, Relatório por secretaria e Relatório completo abrem com o **Resumo por tipo de conta** (e por secretaria).
- Secretaria de cada local = `contasCompleto.predioDe` (Unidade Vinculada do cadastro, senão a categoria) em todas as telas; o antigo bloco
  "CONTAS SEM ESTABELECIMENTO CADASTRADO" acabou (o resumo sem cadastro fica na secretaria, com a etiqueta "resumo · ainda sem cadastro").
- **Agrupar sempre SECRETARIA › LOCAL** (23/12/2026: "primeiro por secretaria e dentro das secretarias agrupa pelos locais"): toda lista de contas
  (A pagar e vencidas, Pagas, Contas encontradas, Vencimentos, Início simples, Detalhamento por lançamento, os 10 que mais gastaram) tem a faixa
  da secretaria (com o total), a faixa do local (com tipos e total) e só então as contas por tipo e mês. Nunca ordenar uma lista só por data/valor.
  No PDF use `contasCompleto.autoTableSemOrfao(doc, cfg, i => ehFaixa(i))`: nenhuma faixa fica sozinha no pé da folha e nenhuma linha se parte.
- **Tudo que o financeiro paga entra no Controle de contas** (23/12/2026): `contasCompleto.escopo(secs, id)` junta o grupo SEGUROS (parcelas,
  tipo Seguro; secretaria do veículo = "VEÍCULOS DA X" do cadastro ou "FROTA X - SEGURADORA") a todas as telas, relatórios e ao Pepe; as multas
  são espelhadas pelo banco (`supabase/migrations/20261223190000_multas_no_controle_de_contas.sql`) no grupo "MULTAS DE TRÂNSITO (FROTA)",
  tipo Multa, um local por veículo, na secretaria da multa; marcar a conta paga marca a multa. Despesa nova com valor (outro grupo) entra do mesmo jeito.
- Pepe (site e Telegram) entende mês ("relatório completo das contas de março") e grupo pelo nome ("das USF").

## Banco de palavras e intérprete do Pepe (Ricardo, 17/12/2026)
> "Esse banco de dados de palavras não deve ativar somente a busca de um lugar, deve ativar qualquer comando … o Pepe vai interpretar o que a pessoa quer."
- `js/pepe-palavras.js` › `interpretar(frase)` roda antes de qualquer regra, no site (`reply` em `js/ajuda-robo.js`) e no Telegram (`aoReceber`): tira saudação e rodeios, corrige erro de digitação das palavras de comando e troca o jeito de falar pelo comando que o Pepe já conhece ("o que falta pagar" → "a pagar", "pra imprimir" → "em pdf", "contas da Celpe" → "contas de luz").
- Frase nova que o Pepe não entendeu: acrescente em `trocas`, `rodeios`, `comecos`, `verbos` ou `apelidos` e a frase em `tests/pepe-palavras.test.mjs`. Nada de regra espalhada.
- Nunca mexe em lançamento em andamento, em resposta que o Pepe pediu, em comando com "/" nem em nome de grupo. Sem nada a traduzir, a frase fica idêntica.
