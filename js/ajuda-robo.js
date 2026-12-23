// Robozinho "PRECISA DE AJUDA?" (pedido do Ricardo, 12/12/2026).
// Um assistente flutuante em todas as telas. O clique abre a tela própria do assistente, onde a pessoa:
//  • pergunta do jeito dela (texto ou voz) e recebe a resposta em passos curtos;
//  • toca em "Mostrar onde fica" e o site destaca o botão certo na tela (com a explicação ao lado);
//  • vai direto para uma secretaria, área ou grupo (só o que o usuário dela pode abrir);
//  • vê as dicas da tela em que está e faz um tour guiado por ela.
// Tudo roda no próprio navegador: sem serviço pago, sem gravar nada no banco e sem mostrar dados de ninguém.
// Visual em css/ajuda-robo.css. Teste: tests/ajuda-robo.browser.cjs (390 e 1366).
(function () {
  'use strict';
  const W = window, D = document;
  if (W.ajudaRobo) return;

  // ── utilidades ──────────────────────────────────────────────
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const S = () => W.S || {};
  const mobile = () => W.matchMedia('(max-width: 960px)').matches;
  const touch = () => W.matchMedia('(pointer: coarse)').matches;
  const reduce = () => W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const visible = el => !!el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const firstVisible = sel => [...D.querySelectorAll(sel)].find(visible) || null;
  const byText = (sel, re) => () => [...D.querySelectorAll(sel)].find(el => visible(el) && re.test(el.textContent || '')) || null;
  const byClick = re => () => [...D.querySelectorAll('button[onclick]')].find(el => visible(el) && re.test(el.getAttribute('onclick') || '')) || null;
  const call = (name, ...args) => (typeof W[name] === 'function' ? (W[name](...args), true) : false);
  const firstName = () => {
    const raw = (D.getElementById('u-name')?.textContent || S().user?.displayName || '').trim();
    if (!raw || raw === '…' || /@/.test(raw)) return '';
    const w = raw.split(/[\s._-]+/)[0];
    return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : '';
  };

  // ── permissões (só mostra o que a pessoa pode abrir) ─────────
  const isAdmin = () => S().isAdmin === true;
  const canMod = id => { try { return typeof W.userCan === 'function' ? W.userCan(id, 'acesso') === true : false; } catch (_) { return false; } };
  const canGroup = (g, action = 'acesso') => { try { return typeof W.userCanGroup === 'function' ? W.userCanGroup(g, action) === true : isAdmin(); } catch (_) { return false; } };
  const canCreateItems = () => { try { return typeof W.userCanCreateItems === 'function' ? W.userCanCreateItems() !== false : true; } catch (_) { return true; } };
  const modOf = g => { try { return W.modForSec?.(g) || ''; } catch (_) { return ''; } };
  const SPECIAL = new Set(['contas', 'distribuicao', 'estoque', 'extintores', 'mulher']);
  const myGroups = () => (S().secs || []).filter(g => g && g.id && canGroup(g));
  const workGroups = (action = 'acesso') => myGroups().filter(g => !SPECIAL.has(modOf(g)) && !g.controle_contas && !g.extra_fields?.controle_contas && canGroup(g, action));
  const contasGroup = () => myGroups().find(g => g.controle_contas || g.extra_fields?.controle_contas || modOf(g) === 'contas');
  const homeSec = g => { try { return W.groupHomeSecretary?.(g)?.name || ''; } catch (_) { return ''; } };
  const canSeeSec = id => { try { return W.userCanSeeSecretaria?.(id) === true || (W.secretaryDestinationCount?.(id) || 0) > 0; } catch (_) { return false; } };
  const hasCamera = () => typeof W.openFieldCapture === 'function' && workGroups().length > 0;

  // ── Natal (14/12/2026): de 1º de dezembro a 6 de janeiro (Dia de Reis), no horário do Recife,
  // o Pepe usa gorro de Papai Noel em todo lugar. Liga e desliga sozinho, todo ano.
  // Para conferir fora da época: ?natal=1 (liga) ou ?natal=0 (desliga) no endereço.
  function diaRecife(d = new Date()) {
    try {
      const p = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Recife', month: 'numeric', day: 'numeric'}).formatToParts(d);
      return {m: +p.find(x => x.type === 'month').value, dia: +p.find(x => x.type === 'day').value};
    } catch (_) { return {m: d.getMonth() + 1, dia: d.getDate()}; }
  }
  function ehNatal(d = new Date()) {
    try {
      const f = new URLSearchParams(location.search).get('natal');
      if (f === '1' || f === '0') return f === '1';
    } catch (_) {}
    const {m, dia} = diaRecife(d);
    return m === 12 || (m === 1 && dia <= 6);
  }
  W.pepeNatal = ehNatal;
  // Gorro: aba branca sobre a testa, cone vermelho caído para a direita e pompom branco.
  const GORRO = `<g class="ajr-gorro">
        <path d="M27 21 C31 3 62 -3 86 6 C99 11 106 21 107 34 C101 27 95 23 88 22 Z" fill="#d62828"/>
        <path d="M58 4 C72 3 84 6 92 12 C84 9 72 8 62 9 Z" fill="#ff5a5a" opacity=".7"/>
        <circle cx="106" cy="36" r="7.5" fill="#ffffff" stroke="#d9dee3" stroke-width="1.5"/>
        <rect x="18" y="15" width="84" height="14" rx="7" fill="#ffffff" stroke="#d9dee3" stroke-width="1.5"/>
      </g>`;

  // ── o robô (desenho próprio) ─────────────────────────────────
  let uid = 0;
  function botSvg() {
    const id = 'ajrg' + (++uid);
    const natal = ehNatal();
    return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs>
      <linearGradient id="${id}h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22c3b4"/><stop offset="1" stop-color="#0b6aa8"/></linearGradient>
      <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1fb3a6"/><stop offset="1" stop-color="#0d5f93"/></linearGradient></defs>
      <g class="ajr-bot-body">
        ${natal ? '' : `<line x1="60" y1="20" x2="60" y2="8" stroke="#0d5f93" stroke-width="4" stroke-linecap="round"/>
        <circle class="ajr-antenna-dot" cx="60" cy="7" r="6" fill="#fbbf24"/>`}
        <rect x="14" y="44" width="10" height="20" rx="5" fill="#0d5f93"/><rect x="96" y="44" width="10" height="20" rx="5" fill="#0d5f93"/>
        <rect x="20" y="20" width="80" height="62" rx="24" fill="url(#${id}h)"/>
        <rect x="30" y="31" width="60" height="40" rx="17" fill="#0a2a43"/>
        <ellipse class="ajr-eye" cx="47" cy="48" rx="7" ry="8.5" fill="#7ff5ea"/><ellipse class="ajr-eye" cx="73" cy="48" rx="7" ry="8.5" fill="#7ff5ea"/>
        <circle cx="49" cy="45" r="2.4" fill="#ffffff"/><circle cx="75" cy="45" r="2.4" fill="#ffffff"/>
        <path d="M49 60 Q60 68 71 60" fill="none" stroke="#7ff5ea" stroke-width="3.6" stroke-linecap="round"/>
        <circle cx="38" cy="62" r="3.4" fill="#f472b6" opacity=".75"/><circle cx="82" cy="62" r="3.4" fill="#f472b6" opacity=".75"/>
        <rect x="36" y="84" width="48" height="26" rx="12" fill="url(#${id}b)"/>
        <circle cx="60" cy="97" r="6" fill="#fbbf24"/><path d="M57.5 97.4l1.8 1.8 3.4-3.6" fill="none" stroke="#0a2a43" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="ajr-arm" d="M84 92 q14 -2 18 -18" fill="none" stroke="#0d5f93" stroke-width="7" stroke-linecap="round"/>
        <circle class="ajr-arm" cx="103" cy="72" r="6" fill="#22c3b4"/>
        <path d="M36 92 q-12 4 -14 14" fill="none" stroke="#0d5f93" stroke-width="7" stroke-linecap="round"/>
        ${natal ? GORRO : ''}
      </g></svg>`;
  }

  // ── sinônimos: o jeito que as pessoas perguntam → a palavra que o assistente conhece ──
  const SIN = {
    lancamento: 'lancamento lancamentos lancar lanca registro registros registrar cadastro cadastrar cadastrei pedido pedidos demanda demandas solicitacao solicitacoes atendimento atendimentos item itens ficha fichas',
    criar: 'criar crio novo nova adicionar adiciono incluir incluo inserir botar colocar abrir fazer cadastrar registrar lancar',
    sub: 'subitem subitens sub dentro filho filhos entrega entregas',
    lote: 'lote varios varias muitos muitas planilha excel massa colar copiar vez tabela',
    concluir: 'concluir conclui concluido concluida concluidos finalizar finalizado terminar terminado resolver resolvido pronto feito baixa encerrar atendido atendida',
    reabrir: 'reabrir reabre desfazer voltar volta reverter',
    editar: 'editar edito corrigir corrijo alterar altero mudar mudo trocar consertar errado errei erro arrumar',
    mover: 'mover movo transferir passar encaminhar redirecionar outro outra lugar',
    excluir: 'excluir exclui apagar apago deletar remover removo lixeira lixo sumiu perdi recuperar restaurar',
    buscar: 'buscar busca procurar procuro pesquisar pesquiso achar acho encontrar encontro localizar pessoa nome telefone cpf',
    foto: 'foto fotos imagem imagens camera fotografia tirar anexar anexo galeria campo',
    mapa: 'mapa mapas gps localizacao local endereco coordenada coordenadas ponto pontos onde rota',
    pdf: 'pdf relatorio relatorios imprimir impressao documento exportar baixar gerar',
    conferir: 'conferir conferencia link compartilhar mandar enviar whatsapp validar confere',
    secretaria: 'secretaria secretarias area areas setor setores menu',
    grupo: 'grupo grupos espaco espacos pasta pastas lista listas',
    contas: 'conta contas luz agua energia internet telefone fatura faturas boleto celpe compesa aqua vencimento pagar paga pago',
    aviso: 'aviso avisos notificacao notificacoes telegram resumo resumos receber alerta alertas mensagem',
    usuario: 'usuario usuarios acesso acessos permissao permissoes login liberar funcionario',
    senha: 'senha senhas esqueci entrar trocar redefinir',
    instalar: 'instalar instalo aplicativo app celular atalho tela inicial',
    offline: 'offline internet sem conexao sincronizar sincronizacao online',
    voltar: 'voltar volta onde estou caminho perdido perdida inicio',
    cores: 'cor cores verde amarelo vermelho rosa selo selos significa significado atrasado atrasados prazo prazos',
    sair: 'sair deslogar logout desconectar',
    exibicao: 'exibicao lista cards card tabela formato ver visualizar mostrar',
    necessidade: 'necessidade especial acamado idoso deficiencia',
    robo: 'robo robozinho assistente ajuda voce quem pepe'
  };
  const CANON = {};
  Object.entries(SIN).forEach(([k, words]) => words.split(' ').forEach(w => { (CANON[w] = CANON[w] || new Set()).add(k); }));
  const STOP = new Set('a o os as e de do da dos das um uma uns umas para pra pro no na nos nas em que como eu me meu minha se por com ao aos ou sobre tem ter esta este essa esse isso aqui la ja nao sim qual quais quero queria preciso gostaria posso consigo faz faco fazer saber ver tudo mais muito ele ela'.split(' '));
  // Na pergunta, cada palavra também vira o assunto (#chave) que ela quer dizer.
  // Nas respostas, só valem as chaves escritas de propósito (#chave) e as palavras como estão.
  function tokens(text, expand = true) {
    const out = new Set();
    String(text || '').split(/\s+/).forEach(raw => { if (raw.startsWith('#')) out.add(raw); });
    norm(text).split(' ').forEach(w => {
      if (!w || STOP.has(w)) return;
      out.add(w);
      if (expand) (CANON[w] || []).forEach(k => out.add('#' + k));
      if (w.length > 4) { const r = w.replace(/(oes|aes|ais|eis|ns|s)$/, ''); out.add(r); if (expand) (CANON[r] || []).forEach(k => out.add('#' + k)); }
    });
    return out;
  }
  // O que a pessoa quer fazer pesa mais do que a coisa sobre a qual ela fala.
  const OBJ = new Set(['#lancamento', '#grupo', '#secretaria', '#sub', '#robo']);
  const near = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && (a.startsWith(b.slice(0, 5)) && b.startsWith(a.slice(0, 5))));

  // ── atalhos de navegação ─────────────────────────────────────
  const GO = {
    inicio: () => call('setView', 'mod'),
    mapa: () => call('setView', 'map'),
    secretarias: () => call('openDemandSecretaria') || call('setView', 'mod'),
    lixeira: () => call('setView', 'trash'),
    adm: () => call('setView', 'adm'),
    avisos: () => call('openWhatsappAvisos'),
    plano: () => call('openPlanoAnual'),
    contatos: () => call('setView', 'cont'),
    responsaveis: () => call('setView', 'resp'),
    instalar: () => call('openInstalarModal'),
    campo: () => call('openFieldCapture'),
    // Com texto: abre a página de resultados da busca. Sem texto: abre a caixa de busca do topo.
    busca: q => setTimeout(() => {
      if (typeof q === 'string' && q.trim() && call('abrirPaginaBuscaGlobal', q.trim())) return;
      call('abrirBuscaGlobalMobile');
    }, 60),
    contas: () => { const g = contasGroup(); return g ? call('openActivity', g.id) : call('renderModulo', 'contas'); }
  };
  // Telas especiais (15/12/2026): cada uma só aparece para quem tem acesso a ela.
  const efx = g => (g && typeof g.extra_fields === 'object' && g.extra_fields) || {};
  const flag = (g, k) => !!g && (g[k] == 1 || g[k] === true || efx(g)[k] == 1 || efx(g)[k] === true);
  const grupoCom = pred => myGroups().find(g => { try { return pred(g); } catch (_) { return false; } }) || null;
  const abrirGrupo = pred => { const g = grupoCom(pred); return g ? call('openActivity', g.id) : false; };
  const modVis = id => isAdmin() || canMod(id);
  const secNome = re => (S().secretarias || []).find(s => re.test(norm(s.name)) && (isAdmin() || canSeeSec(s.id))) || null;
  const ehLeiteG = g => !!W.leiteDados?.isLeiteGroup?.(g);
  const ehPipaG = g => !!W.pipaRefill?.isRefillGroup?.(g);
  const ehLicitG = g => !!W.isLicitacaoGroup?.(g);
  Object.assign(GO, {
    modulo: id => () => call('renderModulo', id),
    extintores: () => call('renderModulo', 'extintores'),
    estoque: () => abrirGrupo(g => flag(g, 'controle_estoque')) || call('renderModulo', 'estoque'),
    distribuicao: () => abrirGrupo(g => flag(g, 'controle_distribuicao') && !ehLeiteG(g)) || call('renderModulo', 'distribuicao'),
    leite: () => abrirGrupo(ehLeiteG),
    multas: () => abrirGrupo(g => flag(g, 'controle_multas')),
    pocos: () => abrirGrupo(g => flag(g, 'controle_pocos')),
    pipa: () => abrirGrupo(ehPipaG),
    licitacoes: () => abrirGrupo(ehLicitG),
    defesa: () => call('openDefesaQuestionarios'),
    agua: () => call('renderWaterCollectionPoints'),
    salalilas: () => abrirGrupo(g => !!W.isSalaLilasGroup?.(g)),
    veiculomulher: () => abrirGrupo(g => !!W.isVeiculoMulherGroup?.(g)),
    veiculomulherPdf: () => !!W.vmAbrir?.({pdf: true}),
    veiculomulherRoteiro: () => !!W.vmAbrir?.({tipo: 'visita', roteiro: true}),
    acoesmulher: () => abrirGrupo(g => !!W.isAcoesMulherGroup?.(g)),
    acoesmulherPdf: () => !!W.aeAbrir?.({aba: 'tudo', pdf: true}),
    mulherAtendimentos: () => abrirGrupo(g => !!W.isMulherAtendGroup?.(g)),
    mulherAtendPsico: () => !!W.maAbrir?.({tipo: 'psicoterapia'}),
    mulherAtendJuridica: () => !!W.maAbrir?.({tipo: 'juridica'}),
    mulherAtendSocial: () => !!W.maAbrir?.({tipo: 'social'}),
    mulherAtendPdf: () => !!W.maAbrir?.({pdf: true}),
    mulherbairros: () => !!W.mbAbrir?.(),
    mulherbairrosPdf: () => !!W.mbAbrir?.({pdf: true}),
    mulherbairrosCompletar: () => !!W.mbAbrir?.({completar: true})
  });
  const searchSel = () => (mobile() ? '.global-search-mobile' : '#global-search-wrap');
  const menuSel = () => (mobile() ? '#sidebar-toggle' : '#sidebar-modules');
  const isGroupScreen = () => !!D.querySelector('#content .group-cmdbar');

  // ── base de respostas ────────────────────────────────────────
  // p: passos (texto fixo, escrito aqui); a: ações. show = destacar na tela; grupo = precisa abrir um grupo antes.
  const ENTRIES = [
    {id: 'inicio', cat: 'Começar', ic: '🏠', t: 'O que dá para fazer neste site',
      k: 'site sistema comecar inicio ajuda o que serve funciona primeira vez visao geral painel',
      p: ['Cada <b>secretaria</b> tem seus <b>grupos</b> (espaços), e dentro deles ficam os <b>lançamentos</b>: pedidos, pessoas, locais, entregas.',
        'Você cria, corrige e conclui lançamentos, tira fotos com localização, vê tudo no mapa e gera relatórios em PDF.',
        'A <b>busca do topo</b> acha qualquer pessoa ou pedido em segundos.'],
      a: [{l: '🏠 Ir para a Visão geral', go: GO.inicio}, {l: '▶ Tour desta tela', tour: true}]},
    {id: 'buscar', cat: 'Começar', ic: '🔎', t: 'Como achar uma pessoa, pedido ou lançamento',
      k: '#buscar nome telefone comunidade sitio achar',
      p: [`Toque em <b>⌕ Buscar</b> no topo${touch() ? '' : ' (ou aperte <b>Ctrl + K</b>)'}.`,
        'Digite o que lembrar: nome, telefone, comunidade, sítio, número…',
        'Os resultados vêm por secretaria e grupo. Toque no resultado e o site abre o lugar certo e destaca o lançamento.'],
      a: [{l: '👉 Mostrar onde fica', show: searchSel, tt: 'Busca do sistema', d: 'Digite aqui o nome, telefone ou lugar. O site procura em tudo o que você pode ver.'},
        {l: '🔎 Abrir a busca agora', go: () => GO.busca()}]},
    {id: 'secretarias', cat: 'Começar', ic: '🏛️', t: 'Como entrar numa secretaria ou área',
      k: '#secretaria #grupo entrar abrir acessar menu lateral',
      p: [mobile() ? 'Toque em <b>☰</b> no canto de cima para abrir o menu.' : 'Use o menu da esquerda, em <b>Áreas operacionais</b>.',
        'Escolha a secretaria. Se ela tiver mais de uma área, o site mostra as portas para você escolher.',
        'Dentro da área ficam os <b>grupos</b>. Toque no grupo para ver os lançamentos.'],
      a: [{l: '👉 Mostrar o menu', show: menuSel, tt: 'Menu das secretarias', d: mobile() ? 'Toque aqui para abrir a lista de secretarias e áreas.' : 'Aqui ficam todas as secretarias e áreas que você pode abrir.'},
        {l: '🧭 Ver a lista para ir direto', tab: 'ir'}]},
    {id: 'conceitos', cat: 'Começar', ic: '🧩', t: 'O que é grupo, item e subitem',
      k: '#grupo #sub #lancamento diferenca significa conceito estrutura organizacao',
      p: ['<b>Grupo</b> (ou espaço): a pasta de um assunto. Ex.: SOLICITAÇÃO DE ÁGUA DE PIPA.',
        '<b>Item</b>: cada lançamento do grupo. Ex.: um pedido, uma família, um local.',
        '<b>Subitem</b>: um lançamento dentro do item. Ex.: cada entrega feita para aquela família.']},
    {id: 'criar', cat: 'Lançamentos', ic: '➕', t: 'Como fazer um novo lançamento',
      k: '#criar #lancamento novo cadastrar registrar pedido demanda pessoa',
      pode: () => canCreateItems() && workGroups('criar').length > 0,
      p: ['Abra o grupo certo (pelo menu ou pela busca).', 'Toque em <b>＋ Criar item</b>.',
        'Escreva o nome de um jeito que qualquer pessoa entenda (quem, o quê e onde), preencha os campos e toque em <b>Salvar</b>.',
        'Na página da secretaria também há o atalho <b>＋ Novo lançamento</b>, que pergunta o espaço.'],
      a: [{l: '👉 Mostrar onde fica', show: '.activity-create-primary', grupo: 'criar', tt: '＋ Criar item', d: 'Toque aqui para abrir o formulário de um lançamento novo neste grupo.'}]},
    {id: 'sub', cat: 'Lançamentos', ic: '↳', t: 'Como lançar um subitem dentro de um item',
      k: '#sub #criar dentro item entrega acompanhamento',
      pode: () => canCreateItems() && workGroups('criar').length > 0,
      p: ['No grupo, ache o item.', 'Toque em <b>+ Sub</b> no item.', 'Preencha e salve. O subitem fica guardado dentro do item.'],
      a: [{l: '👉 Mostrar onde fica', show: byClick(/openItemModal\(\s*null\s*,[^,]+,\s*true/), grupo: 'criar', tt: '+ Sub', d: 'Cria um lançamento dentro deste item.'}]},
    {id: 'lote', cat: 'Lançamentos', ic: '▦', t: 'Como lançar vários de uma vez (planilha)',
      k: '#lote #criar varios excel colar planilha massa',
      pode: () => canCreateItems() && workGroups('criar').length > 0,
      p: ['Abra o grupo e toque em <b>▦ Lançar em lote</b>.', 'A planilha funciona como o Excel: <b>Enter</b> desce, <b>Ctrl + C / Ctrl + V</b> copia e cola (até do Excel), <b>Ctrl + D</b> repete a linha de cima.',
        'O rascunho fica guardado enquanto você trabalha. No fim, toque em <b>Salvar</b>.'],
      a: [{l: '👉 Mostrar onde fica', show: '.bulk-entry-button', grupo: 'criar', tt: '▦ Lançar em lote', d: 'Abre a planilha para lançar muitas linhas de uma vez.'}]},
    {id: 'concluir', cat: 'Lançamentos', ic: '✅', t: 'Como marcar um lançamento como concluído',
      k: '#concluir #reabrir atendido pronto feito finalizar marcar',
      pode: () => workGroups().length > 0,
      p: ['No lançamento, toque em <b>✓ Concluir</b>.', 'Ele vai para a aba <b>Concluídos</b> (ou fica no mesmo lugar com o selo ✅, se o grupo estiver assim).',
        'Errou? Abra <b>Concluídos</b> e toque em <b>↺ Reabrir</b>.'],
      a: [{l: '👉 Mostrar onde fica', show: byClick(/toggleDone\([^)]*,\s*1\s*\)/), grupo: 'editar', tt: '✓ Concluir', d: 'Toque aqui quando o pedido estiver atendido.'}]},
    {id: 'editar', cat: 'Lançamentos', ic: '✏️', t: 'Como corrigir um lançamento',
      k: '#editar errado corrigir mudar nome campo',
      pode: () => workGroups().length > 0,
      p: ['No lançamento, toque em <b>✏️</b> (Editar).', 'Mude o que precisar e toque em <b>Salvar</b>.', 'O site guarda quem mudou e quando.'],
      a: [{l: '👉 Mostrar onde fica', show: byClick(/openItemModal\(\s*'|listaOpenEdit\(/), grupo: 'editar', tt: '✏️ Editar', d: 'Abre o lançamento para corrigir.'}]},
    {id: 'mover', cat: 'Lançamentos', ic: '➡️', t: 'Como mover um lançamento para outro grupo',
      k: '#mover outro grupo secretaria errada transferir redirecionar',
      pode: () => workGroups('editar').length > 1,
      p: ['No lançamento, toque em <b>Mover</b> (ou <b>Redirecionar</b>, nas demandas de campo).', 'Procure o grupo de destino pelo nome ou pela secretaria.', 'Confirme. Os subitens vão junto.'],
      a: [{l: '👉 Mostrar onde fica', show: '.attendance-move-button', grupo: 'editar', tt: 'Mover', d: 'Leva este lançamento para o grupo certo.'}]},
    {id: 'excluir', cat: 'Lançamentos', ic: '🗑️', t: 'Como excluir e como recuperar',
      k: '#excluir lixeira recuperar apagado sumiu restaurar',
      pode: () => workGroups().length > 0,
      p: ['No lançamento, toque em <b>🗑️</b>. Ele vai para a <b>Lixeira</b>, não some de vez.',
        () => (S().canViewTrash ? 'Para trazer de volta, abra <b>♻ Lixeira</b> e toque em <b>Restaurar</b>.' : 'Para trazer de volta, peça a quem administra o sistema: a Lixeira só aparece para quem tem essa permissão.')],
      a: [{l: '♻ Abrir a Lixeira', go: GO.lixeira, pode: () => S().canViewTrash === true}]},
    {id: 'foto', cat: 'Fotos e mapa', ic: '📷', t: 'Como tirar foto no campo (com localização)',
      k: '#foto #mapa camera campo gps registro coordenadas',
      pode: hasCamera,
      p: ['Toque em <b>📷 Registro de campo</b> (na Visão geral ou na página da secretaria).', 'Tire a foto ou escolha da galeria. A data e as coordenadas já vêm marcadas na foto.',
        'Escolha a secretaria e o grupo, escreva o que é e salve. A localização vai junto para o mapa.'],
      a: [{l: '📷 Abrir o Registro de campo', go: GO.campo}, {l: '👉 Mostrar onde fica', show: '.field-capture-banner:not(.disabled), .uv-gesto[onclick*="universoCampo"]', tt: '📷 Registro de campo', d: 'Foto + localização em poucos toques.'}]},
    {id: 'fotoLanc', cat: 'Fotos e mapa', ic: '🖼️', t: 'Como colocar foto num lançamento que já existe',
      k: '#foto anexar galeria imagem lancamento existente',
      pode: () => workGroups('editar').length > 0,
      p: ['Abra o lançamento com <b>✏️</b>.', 'Na parte das fotos, tire uma foto ou escolha da galeria.', 'Toque em <b>Salvar</b>. Para ver as fotos, toque na miniatura.']},
    {id: 'mapa', cat: 'Fotos e mapa', ic: '🗺️', t: 'Como ver os lançamentos no mapa',
      k: '#mapa ver pontos localizacao gps dois dedos zoom',
      p: ['Abra <b>⌖ Mapa geral</b> no menu.', touch() ? 'No celular, use <b>dois dedos</b> para mover e dar zoom. Um dedo só rola a página.' : 'No computador, use <b>Ctrl + rodinha</b> (ou os botões + e −) para dar zoom e arraste para mover.',
        'Toque num ponto para ver o lançamento.'],
      a: [{l: '⌖ Abrir o Mapa geral', go: GO.mapa}]},
    {id: 'pdf', cat: 'Relatórios', ic: '📄', t: 'Como gerar um relatório em PDF',
      k: '#pdf relatorio imprimir prefeita chefe',
      pode: () => myGroups().length > 0,
      p: ['Abra o grupo e toque em <b>📄 PDF</b>.', 'Escolha o que entra (tudo, só em andamento, só concluídos ou alguns) e o modelo.',
        'O PDF já sai com a situação em uma frase, o que foi feito e o que falta, e o rodapé da Prefeitura.'],
      a: [{l: '👉 Mostrar onde fica', show: byText('.group-cmdbar .gcb-tool', /PDF/), grupo: 'ver', tt: '📄 PDF', d: 'Gera o relatório deste grupo.'}]},
    {id: 'conferir', cat: 'Relatórios', ic: '🔗', t: 'Como mandar para alguém conferir (link)',
      k: '#conferir link compartilhar outra pessoa sem login validar',
      pode: () => workGroups('editar').length > 0,
      p: ['No grupo, toque em <b>⚙️ Mais</b> e depois em <b>🔗 Link de conferência</b>. Para um só lançamento, use o <b>🔗</b> ao lado do ✏️.',
        'Copie o link e mande para a pessoa. Ela abre sem precisar de senha.', 'Cada lançamento conferido ganha o selo <b>✓ Conferido</b>.'],
      a: [{l: '👉 Mostrar onde fica', show: '.group-cmdbar .gcb-actions > summary', grupo: 'editar', tt: '⚙️ Mais', d: 'Aqui ficam o link de conferência, editar o grupo e outras opções.'}]},
    {id: 'exibicao', cat: 'Relatórios', ic: '👁', t: 'Como ver em lista, cards ou tabela',
      k: '#exibicao tabela lista cards formato organizar',
      pode: () => myGroups().length > 0,
      p: ['No grupo, toque em <b>👁 Exibição</b>.', 'Escolha <b>Lista</b>, <b>Cards</b> ou <b>Formato de tabela</b>.', 'Se quiser, salve como padrão do grupo.'],
      a: [{l: '👉 Mostrar onde fica', show: '.gcb-view > summary', grupo: 'ver', tt: '👁 Exibição', d: 'Muda o jeito de ver os lançamentos.'}]},
    {id: 'cores', cat: 'Relatórios', ic: '🎨', t: 'O que significam as cores e os selos',
      k: '#cores atrasado prazo urgente selo verde amarelo vermelho rosa',
      p: ['<b>Verde</b>: concluído ou em dia.', '<b>Âmbar (amarelo)</b>: precisa de atenção, prazo chegando.', '<b>Vermelho</b>: atrasado ou problema de verdade.',
        '<b>Rosa</b>: necessidade especial (acamado, idoso…).', '<b>✓ Conferido</b>: alguém já conferiu pelo link.']},
    {id: 'necessidade', cat: 'Lançamentos', ic: '🫶', t: 'Necessidade especial (acamado, idoso)',
      k: '#necessidade acamado idoso pipa prioridade',
      pode: () => workGroups().length > 0,
      p: ['No formulário do lançamento aparece a pergunta <b>“Existe alguma necessidade especial?”</b> (nos grupos de água de pipa ela já vem ligada).',
        'Marque <b>Pessoa acamada</b>, <b>Idoso</b> ou <b>Outros</b> (e escreva qual).', 'O lançamento ganha o selo rosa e aparece no filtro do painel.']},
    {id: 'contas', cat: 'Contas', ic: '💰', t: 'Como lançar uma conta (água, luz, internet…)',
      k: '#contas lancar conta nova fatura',
      pode: () => !!contasGroup(),
      p: ['Abra o <b>Controle de Contas</b> e toque em <b>＋ Lançar conta</b>.', 'Escolha o local, o tipo, o mês e o valor. Diga se já foi paga.',
        'Tem muitas? Use <b>📋 Várias de uma vez</b> e cole as linhas da planilha.'],
      a: [{l: '👉 Mostrar onde fica', show: '.ccf-new-top', before: GO.contas, tt: '＋ Lançar conta', d: 'Abre o formulário em passos para registrar a conta.'}]},
    {id: 'contasProcurar', cat: 'Contas', ic: '🔎', t: 'Como procurar uma conta',
      k: '#contas #buscar procurar conta valor mes contrato',
      pode: () => !!contasGroup(),
      p: ['No <b>Controle de Contas</b>, abra <b>🔎 Procurar contas</b>.', 'Digite o que lembrar: local, conta contrato, valor (ex.: 15,15) ou mês (ex.: dez 2026).'],
      a: [{l: '👉 Mostrar onde fica', show: byText('.cc-workspace-tab', /Procurar/), before: GO.contas, tt: '🔎 Procurar contas', d: 'Acha qualquer conta pelo que você lembrar.'}]},
    {id: 'contasCompleto', cat: 'Contas', ic: '📊', t: 'Relatório completo das contas (por secretaria, prédio e ano)',
      k: '#contas #relatorio relatorio completo geral anual consolidado contas pagas a pagar secretaria predio predios ano mes pdf',
      pode: () => !!contasGroup(),
      p: ['No <b>Controle de Contas</b>, toque em <b>📊 Relatório completo</b> (no topo ou em 🧰 Mais ferramentas).', 'Ele abre no ano atual. No alto fica o resumo: por secretaria, por tipo, mês a mês, o que falta pagar e os prédios que mais gastaram.',
        'Embaixo vem o detalhe: cada secretaria, cada prédio e os 12 meses de cada tipo de conta, com a cor da situação.', 'Troque o ano, o mês, a secretaria, o local (ou um grupo, como as USF), o tipo ou a situação nos filtros do topo e toque em <b>📄 Baixar o PDF completo</b>.', 'Aqui no chat, peça: <i>relatório completo das contas</i> ou <i>relatório completo das contas de 2025 da saúde</i>.'],
      a: [{l: '👉 Mostrar onde fica', show: '.cs-rel-completo', before: GO.contas, tt: '📊 Relatório completo', d: 'Todas as contas do ano, com PDF.'}]},
    {id: 'contasFiltros', cat: 'Contas', ic: '🧭', t: 'Filtrar as contas por ano, mês, datas, secretaria, local ou grupo (USF)',
      k: '#contas filtro filtros filtrar ano mes meses intervalo datas periodo secretaria local grupo unidades usf escolas pocos tipo situacao pdf',
      pode: () => !!contasGroup(),
      p: ['No <b>Controle de Contas</b>, a barra do topo vale para <b>todas as abas</b> e para o <b>📄 PDF</b> de cada uma.', 'Escolha o <b>📅 Ano</b> (abre no ano atual), o <b>🗓️ Mês</b> ou o intervalo <b>De / Até</b> (pelo vencimento).',
        'Escolha a <b>🏛️ Secretaria</b> e, em <b>📍 Local ou grupo</b>, um prédio ou um grupo inteiro: <i>USF · todas as unidades</i> mostra cada USF separada, com seus tipos de conta.', 'Depois o <b>🧾 Tipo de conta</b> e a <b>✅ Situação</b>. A linha <b>Filtros aplicados</b> mostra tudo o que está valendo; <b>✕ Limpar filtros</b> volta ao ano atual.'],
      a: [{l: '👉 Mostrar onde fica', show: '#cc-filtro-local', before: () => { GO.contas(); setTimeout(() => { const g = contasGroup(); if (g && !document.getElementById('cc-filtro-local')) window.ccSetModo?.(g.id, 'resumo'); }, 400); }, tt: '📍 Local ou grupo', d: 'Escolha um prédio ou um grupo inteiro, como as USF.'}]},
    {id: 'contasTudo', cat: 'Contas', ic: '🧾', t: 'Seguros, multas e tudo que o financeiro paga no Controle de contas',
      k: '#contas tudo despesas despesa financeiro pagar seguro seguros parcela apolice multa multas transito frota veiculo agrupado secretaria local qual valor quanto ultimo lancado periodo intervalo datas',
      pode: () => !!contasGroup(),
      p: ['O <b>Controle de Contas</b> junta tudo que o financeiro paga: luz, água, internet, aluguel, as parcelas dos <b>🛡️ Seguros</b> da frota e as <b>🚨 Multas</b> de trânsito.', 'As multas entram sozinhas no grupo <b>MULTAS DE TRÂNSITO (FROTA)</b>, um local por veículo, na secretaria da multa. Marcar a conta da multa como paga aqui também marca a multa como paga.',
        'Em todas as telas e PDFs as contas vêm agrupadas <b>primeiro por secretaria</b> e, dentro dela, <b>por local</b>, com o total de cada um.',
        'Pergunte direto: <b>“qual o valor do aluguel da Casa da Juventude?”</b> (o último lançado) ou <b>“qual o valor da luz de agosto de 2026 do Conselho Tutelar?”</b>. Para relatório com PDF: <b>“relatório de 22 de agosto a 14 de outubro de 2026 dos gastos de luz da Saúde”</b>.'],
      a: [{l: '👉 Abrir o Controle de Contas', go: GO.contas}]},
    {id: 'fichas', cat: 'Contas', ic: '🗃️', t: 'Fichas dos locais: relógio da Celpe, hidrômetro da Compesa e cadastro',
      k: '#contas ficha fichas locais predio predios relogio relogios hidrometro matricula compesa aqua cdc celpe conta contrato medidor tabelinha',
      pode: () => !!contasGroup(),
      p: ['No <b>Controle de Contas</b>, em <b>🧰 Mais ferramentas</b>, abra <b>🗃️ Fichas dos locais</b>.', 'Cada prédio aparece numa tabelinha com os números da Celpe e da Compesa e todas as informações do cadastro.',
        'Escolha quais locais, a secretaria e o formato, e toque em <b>📄 PDF das fichas</b>.', 'Aqui no chat, peça: <i>PDF das fichas dos locais</i>, <i>relógios da Celpe</i> ou <i>qual o relógio do mercado público</i>.'],
      a: [{l: '👉 Mostrar onde fica', show: '.cs-porta[data-cs="fichas"]', before: GO.contas, tt: '🗃️ Fichas dos locais', d: 'Uma tabelinha por prédio, com PDF.'}]},
    {id: 'voltar', cat: 'Começar', ic: '🧭', t: 'Como voltar ou saber onde estou',
      k: '#voltar caminho perdido onde estou tela anterior',
      p: ['No topo de cada tela fica a barra com <b>← Voltar</b> e o caminho (Visão geral › Secretaria › Grupo).', 'Toque em qualquer parte do caminho para subir direto até ela.'],
      a: [{l: '👉 Mostrar onde fica', show: '#content > .nav-trail', tt: 'Voltar e caminho', d: '← Voltar sobe um nível. O caminho mostra onde você está.'}]},
    {id: 'offline', cat: 'Conta e acesso', ic: '📶', t: 'O site funciona sem internet?',
      k: '#offline internet caiu sem sinal zona rural',
      p: ['Sim, para lançar. O que você salvar sem internet fica guardado no aparelho.', 'Quando a internet voltar, o site envia sozinho. O selo no topo mostra se está <b>Online</b> ou com envios pendentes.',
        'Quer enviar na hora? Toque nesse selo.'],
      a: [{l: '👉 Mostrar onde fica', show: '#offline-chip', tt: 'Conexão', d: 'Mostra se está online. Toque para sincronizar agora.'}]},
    {id: 'instalar', cat: 'Conta e acesso', ic: '📱', t: 'Como instalar no celular',
      k: '#instalar app aplicativo icone tela inicial',
      pode: () => typeof W.openInstalarModal === 'function',
      p: ['Toque em <b>📱 Instalar</b> no topo e siga os passos do seu celular.', 'Depois o site abre pelo ícone, como um aplicativo.'],
      a: [{l: '📱 Ver como instalar', go: GO.instalar}]},
    {id: 'senha', cat: 'Conta e acesso', ic: '🔑', t: 'Esqueci minha senha / quero trocar',
      k: '#senha esqueci trocar nova redefinir entrar',
      p: ['Na tela de entrada, toque em <b>🔑 Esqueci minha senha</b>. O link chega no seu e-mail de contato e vale por 30 minutos.',
        () => (isAdmin() ? 'Como administrador, você também troca a senha de qualquer pessoa em <b>⚙ Administração</b>, no cadastro do usuário.' : 'Para trocar a senha, peça a quem administra o sistema.')],
      a: [{l: '⚙ Abrir Administração', go: GO.adm, pode: isAdmin}]},
    {id: 'sair', cat: 'Conta e acesso', ic: '↪', t: 'Como sair com segurança',
      k: '#sair computador compartilhado',
      p: ['Toque em <b>↪ Sair</b> no topo. Em computador de uso comum, saia sempre ao terminar.'],
      a: [{l: '👉 Mostrar onde fica', show: '#logout-btn', tt: '↪ Sair', d: 'Encerra o acesso neste aparelho.'}]},
    {id: 'usuarios', cat: 'Administração', ic: '👥', t: 'Como criar usuário e liberar acesso',
      k: '#usuario novo funcionario permissao liberar acesso secretaria grupo',
      pode: isAdmin,
      p: ['Abra <b>⚙ Administração</b> (em Cadastros e sistema).', 'Crie o usuário e marque as áreas, secretarias ou grupos que ele pode ver e lançar.',
        'A pessoa só enxerga o que foi liberado, no menu, na busca e neste assistente.'],
      a: [{l: '⚙ Abrir Administração', go: GO.adm}]},
    {id: 'avisos', cat: 'Administração', ic: '🔔', t: 'Avisos e resumos no Telegram',
      k: '#aviso telegram resumo diario semanal mensal receber',
      pode: () => isAdmin() && typeof W.openWhatsappAvisos === 'function',
      p: ['Abra <b>🔔 Avisos</b> em Cadastros e sistema.', 'Cada pessoa pode receber cada lançamento, ou só resumos diário, semanal e mensal, filtrados pela secretaria dela.'],
      a: [{l: '🔔 Abrir Avisos', go: GO.avisos}]},
    {id: 'personalizar', cat: 'Administração', ic: '🎛️', t: 'Como escolher o que aparece em cada página',
      k: 'personalizar blocos esconder mostrar pagina tela organizar',
      pode: isAdmin,
      p: ['Na página da secretaria, toque em <b>🎛️</b> na faixa do topo.', 'No grupo, use <b>⚙️ Mais › 🎛️ Personalizar esta tela</b>.', 'Ligue ou desligue os blocos e veja a prévia na hora. Vale para todos.']},
    {id: 'plano', cat: 'Plano anual', ic: '🎯', t: 'Plano anual (2027, 2028…): ver e marcar a situação de cada item',
      k: 'plano anual 2027 2028 2029 ano anos card cartao meta metas acao acoes planejamento execucao executado situacao responsavel marcar secretaria pdf completo sem plano',
      // Só aparece para quem tem algum plano no seu acesso (o mesmo botão 🎯 do menu).
      pode: () => typeof W.openPlanoAnual === 'function' && (isAdmin() || visible(D.getElementById('nav-plano'))),
      p: ['Na página de cada secretaria, o card grande <b>🎯 Plano anual</b> fica no topo dos espaços, com um quadrinho para cada ano (2027, 2028…). Toque no ano para abrir. Ano tracejado com <b>Ainda sem plano</b> é ano sem plano cadastrado.', 'Também abre pelo menu: <b>🎯 Plano anual</b>. Dentro dele, a faixa <b>📅 Anos do plano</b> troca de ano e, para quem vê mais de uma secretaria, as abas trocam de secretaria.', 'Cada item mostra a situação: <b>Em planejamento</b>, <b>Em execução</b> ou <b>Executado</b>. Só quem foi escolhido como responsável muda a situação; quem vê a secretaria acompanha.',
        'Use os filtros (seção, mês, situação) e <b>🖨️ Relatório em PDF</b>. Quem vê tudo no site também abre o <b>📄 PDF completo</b>.', 'No Telegram, peça ao PEPE: <i>plano anual</i>, <i>plano 2027 da mulher</i>, <i>plano executados</i> ou <i>plano em pdf</i>.'],
      a: [{l: '🎯 Abrir o Plano anual', go: GO.plano}]},
    {id: 'salalilas', cat: 'Telas especiais', ic: '🟣', t: 'Sala Lilás: notificações compulsórias (SINAN) e encaminhamentos',
      k: 'sala lilas notificacao notificacoes compulsoria compulsorias sinan ficha violencia vitima enfermagem medico encaminhamento encaminhamentos encaminhar secretaria email emails conferida',
      // Só para quem tem acesso ao grupo SALA LILÁS da Secretaria da Mulher (dados sigilosos).
      pode: () => !!grupoCom(g => !!W.isSalaLilasGroup?.(g)),
      p: ['Abra a <b>Secretaria da Mulher</b> e toque no card <b>🟣 Sala Lilás</b>.', 'Em <b>＋ Nova notificação</b> a ficha (modelo SINAN) vem em 7 passos curtos: notificação, pessoa atendida, residência, violência, provável autor, encaminhamento e quem preencheu. Dá para anexar PDF ou foto da ficha.',
        'Para apagar, use <b>🗑️ Excluir</b> na linha da notificação, na ficha ou no encaminhamento: o sistema pede confirmação, cancela o aviso de e-mail que ainda não saiu e manda para a lixeira (dá para restaurar).',
        'Na ficha, toque em <b>🔎 Marcar como conferida</b> e em <b>➡️ Encaminhar</b> para mandar a uma secretaria. A aba <b>✉️ E-mails das secretarias</b> guarda para onde vai o aviso: com o envio automático ligado, o e-mail sai em até 1 minuto; se a secretaria ainda não tem e-mail, o aviso espera e sai sozinho quando cadastrar (o e-mail leva só o protocolo, sem dados da pessoa).',
        'No Telegram, peça ao PEPE: <i>sala lilás</i> ou <i>notificações da sala lilás</i>.'],
      a: [{l: '🟣 Abrir a Sala Lilás', go: GO.salalilas}]},
    {id: 'veiculomulher', cat: 'Telas especiais', ic: '🚐', t: 'Veículo da Secretaria da Mulher: visitas domiciliares, viagens e cedência (diário de bordo)',
      k: 'veiculo carro secmulher mulher diario de bordo visita visitas domiciliar domiciliares viagem viagens cedencia cedencias emprestimo emprestado motorista cnh habilitacao km quilometragem hodometro rodados inicial final proxima vencida agenda bairro distrito evento ficha roteiro semana segunda zona rural urbana medida protetiva processo',
      // Só para quem tem acesso ao grupo VEÍCULO SECMULHER (as visitas trazem dados das mulheres atendidas).
      pode: () => !!grupoCom(g => !!W.isVeiculoMulherGroup?.(g)),
      p: ['Abra a <b>Secretaria da Mulher</b> e toque em <b>🚐 VEÍCULO SECMULHER</b>: abre o diário de bordo do carro.', 'Toque numa das portas: <b>🏠 Registrar visita domiciliar</b>, <b>🛣️ Registrar viagem</b> ou <b>🤝 Registrar cedência</b>. O km inicial já vem com o último km registrado, e o km rodado aparece sozinho quando você digita o km final. Motorista que já dirigiu completa a CNH e o contato.',
        'Cada saída vira um card com a data na frente. Use as abas (Tudo, Visitas, Viagens, Cedência), o <b>📅 Período</b>, os chips <b>📍 Por bairro ou distrito</b> e a busca; o <b>📄 PDF</b> do topo sai com o timbre, os filtros aplicados e o resumo por bairro.',
        'Na visita, digite o nome e escolha a <b>ficha da mulher</b>: a visita aparece na ficha dela. Marque a <b>Data da próxima visita</b> (+7, +15 ou +30 dias): a ficha, o painel <b>📅 Próximas visitas</b> e a agenda da Casa Lilás mostram quantos dias faltam, em âmbar perto da data e em vermelho quando vence.',
        'O botão <b>🗺️ Roteiro da semana (PDF)</b> monta o roteiro das visitas de segunda a domingo: duas listas de até 10 mulheres acompanhadas, <b>zona urbana</b> e <b>zona rural</b> (distritos e sítios), por bairro ou distrito, com nome, endereço, contato, nº do processo da medida protetiva e a data marcada. Toda <b>segunda às 7h</b> o Pepe manda esse PDF pelo Telegram para quem foi marcado no painel <b>🔔 Avisos</b> › 🗺️ Roteiro semanal (e tem acesso à Secretaria da Mulher).',
        'Aqui no chat ou no Telegram, peça: <i>roteiro de visitas da semana</i>, <i>visitas domiciliares do veículo da mulher</i>, <i>quais mulheres têm visita vencida</i>, <i>viagens da secmulher de dezembro</i> ou <i>diário de bordo em pdf</i>.'],
      a: [{l: '🚐 Abrir o diário de bordo', go: GO.veiculomulher}, {l: '📄 PDF do diário de bordo', go: GO.veiculomulherPdf}, {l: '🗺️ Roteiro da semana', go: GO.veiculomulherRoteiro}]},
    {id: 'acoesmulher', cat: 'Telas especiais', ic: '🌺', t: 'Ações e eventos da Secretaria da Mulher de Pernambuco: agenda com data, hora, local, bairro, finalidade, público-alvo e parceiros',
      k: 'acoes acao eventos evento agenda convite convites solenidade mulher pernambuco estado estadual secmulher pe local data hora finalidade publico alvo parceiros parceria bairro distrito proximo proximos calendario lembrete mapa',
      pode: () => !!grupoCom(g => !!W.isAcoesMulherGroup?.(g)),
      p: ['Abra a <b>Secretaria da Mulher</b> e toque em <b>🌺 SECRETARIA DA MULHER DE PERNAMBUCO - AÇÕES E EVENTOS</b>: abre a agenda.', 'Toque em <b>＋ Novo evento</b> e preencha título, data, hora, local, <b>bairro</b> (ou distrito; fora de Sertânia, a cidade, como Recife), finalidade, público-alvo e parceiros. Título e bairro são obrigatórios; os parceiros que já apareceram viram botões para tocar.',
        'O próximo evento fica em destaque com a contagem regressiva, <b>🗺️ Ver no mapa</b> e <b>📅 Pôr na minha agenda</b> (o celular salva com lembrete um dia antes). Abaixo, a linha do tempo por mês; os que já passaram ficam em <b>✅ Já aconteceram</b>. As pílulas <b>📍 Por bairro</b> filtram por bairro ou distrito.',
        'O <b>📄 PDF</b> do topo sai com o timbre, os filtros aplicados e uma tabela por bairro. Aqui no chat ou no Telegram, peça: <i>próximos eventos da mulher</i> ou <i>ações e eventos da mulher em pdf</i>.'],
      a: [{l: '🌺 Abrir a agenda de eventos', go: GO.acoesmulher}, {l: '📄 PDF da agenda', go: GO.acoesmulherPdf}]},
    {id: 'mulherAtendimentos', cat: 'Telas especiais', ic: '🗣️', t: 'Atendimentos da Secretaria da Mulher: Psicoterapia, Orientação jurídica e Acompanhamento social',
      k: 'atendimento atendimentos mulher secmulher psicoterapia psicologa psicologo terapia sessao orientacao juridica advogada juridico direitos acompanhamento social assistente bairro bairros distrito distritos anamnese registrar lancar',
      // Só para quem tem acesso ao grupo ATENDIMENTOS da Secretaria da Mulher (dados das mulheres atendidas).
      pode: () => !!grupoCom(g => !!W.isMulherAtendGroup?.(g)),
      p: ['Abra a <b>Secretaria da Mulher</b> e toque em <b>🗣️ ATENDIMENTOS</b>: aparecem três cards grandes, <b>🌱 Psicoterapia</b>, <b>⚖️ Orientação jurídica</b> e <b>🤝 Acompanhamento social</b>, cada um com quantos atendimentos tem.',
        'Toque no card para ver só os atendimentos dele (toque de novo para ver todos). Para lançar, use <b>＋ Registrar</b> no card: escolha a mulher pela lista (nome, CPF ou data de nascimento; se ela ainda não tem ficha, <b>＋ Cadastrar nova mulher</b> ali mesmo), a data, o <b>bairro ou distrito</b> (obrigatório; vem sozinho da ficha dela) e as anotações. Dá para anexar PDF ou foto.',
        '<b>📍 Por bairro ou distrito</b> mostra quantos atendimentos houve em cada lugar; toque num bairro para filtrar. Use também o <b>📅 Período</b> e a busca. O <b>📄 PDF</b> do topo sai com o timbre da Prefeitura e os filtros aplicados.',
        'As fichas próprias de Psicoterapia e de Acompanhamento social entram assim que a equipe mandar os modelos. Aqui no chat ou no Telegram, peça: <i>atendimentos da mulher deste mês</i> ou <i>atendimentos da mulher em pdf</i>.'],
      a: [{l: '🗣️ Abrir Atendimentos', go: GO.mulherAtendimentos}, {l: '🌱 Psicoterapia', go: GO.mulherAtendPsico}, {l: '⚖️ Orientação jurídica', go: GO.mulherAtendJuridica}, {l: '🤝 Acompanhamento social', go: GO.mulherAtendSocial}, {l: '📄 PDF dos atendimentos', go: GO.mulherAtendPdf}]},
    {id: 'mulherbairros', cat: 'Telas especiais', ic: '📍', t: 'Bairro ou distrito na Secretaria da Mulher e o Cuidado por bairro (relatório por bairro)',
      k: 'bairro bairros distrito distritos povoado povoados localidade zona rural mulher mulheres secmulher cuidado mapa constelacao ranking completar obrigatorio regiao onde moram',
      // Só para quem tem acesso a algum espaço da Secretaria da Mulher (os dados são das mulheres atendidas).
      pode: () => !!grupoCom(g => !!W.mbPedeBairro?.(g)),
      p: ['Em <b>todo lançamento da Secretaria da Mulher</b> (ficha, ocorrência, atendimento, Sala Lilás, veículo, ações e os demais espaços) o campo <b>📍 Bairro ou distrito</b> é obrigatório. Toque nele e escolha na lista: bairros da cidade, distritos (Albuquerque Né, Algodões, Henrique Dias, Rio da Barra), povoados, zona rural ou outro município. Se não achar, digite o nome e toque em <b>＋ Usar</b>: a grafia fica padronizada sozinha.',
        'Mora num distrito ou povoado? No campo bairro vai o distrito ou o povoado. A ocorrência e o atendimento já vêm com o bairro da ficha da mulher.',
        'Na Casa Lilás, o cartão <b>📍 Cuidado por bairro</b> abre o mapa do cuidado: a constelação dos lugares (a cidade no meio, os distritos em volta), o ranking com as cores de cada tipo de lançamento, filtros de período, região e tipo, e a lista de cada bairro. O <b>📄 PDF</b> sai com o timbre e os filtros aplicados no topo.',
        'Lançamentos antigos sem bairro aparecem em <b>🧩 Completar bairros</b>, com sugestão pelo endereço quando dá para ter certeza: um toque em cada.',
        'Aqui no chat ou no Telegram, peça: <i>atendimentos da mulher por bairro</i>, <i>mulheres do bairro Centro</i> ou <i>mapa do cuidado em pdf</i>.'],
      a: [{l: '📍 Abrir o Cuidado por bairro', go: GO.mulherbairros}, {l: '📄 PDF por bairro', go: GO.mulherbairrosPdf}, {l: '🧩 Completar bairros', go: GO.mulherbairrosCompletar}]},
    {id: 'extintores', cat: 'Telas especiais', ic: '🧯', t: 'Controle de Extintores: validade, recarga e relatório',
      k: 'extintor extintores validade recarga vencido vencidos vencer inspecao localizacao abc co2 bombeiro',
      pode: () => modVis('extintores'),
      p: ['Abra <b>🧯 Controle de Extintores</b> no menu.', 'Cada extintor mostra onde fica, o tipo e as datas de recarga e validade. Os vencidos e os que vencem logo aparecem em destaque.',
        'Use <b>🖨️ PDF</b> para o relatório. Aqui no chat, peça: <i>extintores vencidos</i>.'],
      a: [{l: '🧯 Abrir Extintores', go: GO.extintores}]},
    {id: 'estoque', cat: 'Telas especiais', ic: '📦', t: 'Controle de Estoque e requisições de compra',
      k: 'estoque produto produtos entrada saida critico minimo requisicao compra frasco caixa almoxarifado',
      pode: () => modVis('estoque') || !!grupoCom(g => flag(g, 'controle_estoque')),
      p: ['Abra o grupo de <b>📦 Controle de Estoque</b>.', 'Lance as entradas e saídas de cada produto. O que está abaixo do mínimo aparece como <b>estoque crítico</b>.',
        'Falta produto? Faça a <b>requisição de compra</b> na mesma tela. Aqui no chat, peça: <i>estoque crítico</i>.'],
      a: [{l: '📦 Abrir Estoque', go: GO.estoque}]},
    {id: 'frota', cat: 'Telas especiais', ic: '🚗', t: 'Frota: seguros, multas e IPVA dos veículos',
      k: 'frota veiculo veiculos carro placa seguro seguros vencido vigencia multa multas infracao defesa recurso ipva licenciamento',
      pode: () => modVis('frota') || !!contasGroup() || !!grupoCom(g => flag(g, 'controle_multas')),
      p: ['Os <b>seguros</b> ficam no Controle de Contas, grupo SEGUROS, com a vigência de cada veículo.', 'As <b>multas</b> ficam no Controle de Multas, com o vencimento e o prazo de defesa de cada uma.',
        'Aqui no chat, peça: <i>PDF dos seguros vencidos</i>, <i>multas a vencer</i> ou <i>multas em aberto</i>.'],
      a: [{l: '🚗 Abrir Frota', go: GO.modulo('frota'), pode: () => modVis('frota')}, {l: '🧾 Abrir Controle de Multas', go: GO.multas, pode: () => !!grupoCom(g => flag(g, 'controle_multas'))},
        {l: '💰 Abrir Controle de Contas', go: GO.contas, pode: () => !!contasGroup()}]},
    {id: 'pocos', cat: 'Telas especiais', ic: '🕳️', t: 'Perfuração de poços: situação, pagamento e PDF',
      k: 'poco pocos perfuracao perfurado perfurados pago pagos vazao profundidade sondagem comunidade',
      pode: () => !!grupoCom(g => flag(g, 'controle_pocos')),
      p: ['Abra o grupo de <b>perfuração de poços</b>.', 'Use os filtros da tela (situação da perfuração, pagamento) e gere o PDF: ele mostra os filtros aplicados no topo.',
        'Aqui no chat, peça: <i>poços perfurados e não pagos</i>.'],
      a: [{l: '🕳️ Abrir Poços', go: GO.pocos}]},
    {id: 'pipa', cat: 'Telas especiais', ic: '🚰', t: 'Água de pipa: reabastecimento e necessidades especiais',
      k: 'pipa carro pipa caminhao agua abastecimento reabastecer reabastecimento cisterna acamado idoso necessidade especial',
      pode: () => !!grupoCom(ehPipaG),
      p: ['Abra o grupo de <b>água de pipa</b>.', 'Cada local mostra o último abastecimento e quando precisa de novo. Os atrasados aparecem primeiro.',
        'No lançamento, marque se há <b>pessoa acamada</b>, <b>idoso</b> ou outra necessidade especial.'],
      a: [{l: '🚰 Abrir Água de pipa', go: GO.pipa}]},
    {id: 'licitacoes', cat: 'Telas especiais', ic: '📑', t: 'Licitações e contratos',
      k: 'licitacao licitacoes contrato contratos processo pregao edital vencido vencer vigencia autorizado concluido',
      pode: () => !!grupoCom(ehLicitG),
      p: ['Abra a <b>Central de licitações</b>: escolha o ano e o grupo, e a planilha mostra cada processo e a situação.',
        'Aqui no chat, peça: <i>contratos vencidos</i> ou <i>contratos a vencer</i>.'],
      a: [{l: '📑 Abrir Licitações', go: GO.licitacoes}]},
    {id: 'leite', cat: 'Telas especiais', ic: '🥛', t: 'Recebimento de leite: litros, produtores e quanto pagar',
      k: 'leite recebimento recebido litros produtor produtores cabra resfriador quinzena pagar pagamento cota cedoca',
      pode: () => !!grupoCom(ehLeiteG),
      p: ['Abra o grupo <b>🥛 Recebimento de Leite</b> e lance o dia: quantos litros cada produtor entregou.',
        'A tela soma os litros e calcula quanto pagar por semana, quinzena ou mês, com o preço do período.',
        'Aqui no chat, peça: <i>leite desta quinzena</i> ou <i>PDF do leite de novembro</i>.'],
      a: [{l: '🥛 Abrir o Recebimento de Leite', go: GO.leite}]},
    {id: 'distribuicao', cat: 'Telas especiais', ic: '🚚', t: 'Controle de Distribuição: leite, cestas e benefícios',
      k: 'distribuicao distribuir entrega entregue beneficiario beneficiarios cesta cestas beneficio paciente',
      pode: () => modVis('distribuicao') || !!grupoCom(g => flag(g, 'controle_distribuicao')),
      p: ['Abra o grupo de <b>🚚 Distribuição</b>.', 'Cada beneficiário é um lançamento. Marque a entrega e veja quem ainda não recebeu.'],
      a: [{l: '🚚 Abrir Distribuição', go: GO.distribuicao}]},
    {id: 'mulher', cat: 'Telas especiais', ic: '🙋‍♀️', t: 'Rede da Mulher: cadastros e atendimentos',
      k: 'mulher mulheres secretaria casa lilas rede protecao assistencia atendimento atendimentos cadastrada cadastro cpf violencia',
      pode: () => modVis('mulher'),
      p: ['Abra <b>🙋‍♀️ Rede de Assistência e Proteção da Mulher</b>.', 'No atendimento, o primeiro campo é a lista das mulheres cadastradas (nome, CPF ou nascimento). Se ela não estiver, cadastre ali mesmo.'],
      a: [{l: '🙋‍♀️ Abrir Rede da Mulher', go: GO.modulo('mulher')}]},
    {id: 'mulherEmail', cat: 'Telas especiais', ic: '🚨', t: 'E-mails urgentes da Secretaria da Mulher (entram sozinhos)',
      k: 'email emails e-mail urgente urgentes conferir a conferir mulher caixa delegacia depol oficio tjpe medida protetiva chegou juntar conferido automatico automacao',
      pode: () => modVis('mulher'),
      p: ['Todo e-mail da Delegacia, TJPE, Ministério Público, hospital, CREAS/CRAS ou Disque Denúncia que chega em <b>mulher@sertania.pe.gov.br</b> entra sozinho no site em até 1 minuto, com os PDFs anexados. Ninguém precisa autorizar.',
        'Se o e-mail traz o CPF ou o nome completo de uma mulher que já tem ficha, ele vira uma <b>ocorrência 🚨</b> na ficha dela. Se não dá para saber quem é, vira uma ficha nova <b>A CONFERIR</b> no topo de Mulheres cadastradas.',
        'Na Casa Lilás aparece o aviso vermelho <b>🚨 E-mail urgente para conferir</b>. Abra a ficha e toque em <b>✔ Conferido</b>; se a mulher já tinha ficha, toque antes em <b>🔗 Juntar à ficha dela</b>.'],
      a: [{l: '🙋‍♀️ Abrir Rede da Mulher', go: GO.modulo('mulher')}]},
    {id: 'agenda', cat: 'Telas especiais', ic: '📅', t: 'Agenda da Prefeita',
      k: 'agenda prefeita compromisso compromissos reuniao evento hoje amanha semana',
      pode: () => modVis('agenda_prefeita'),
      p: ['Abra <b>📅 Agenda da Prefeita</b> no menu e lance cada compromisso com data e hora.', 'Aqui no chat, peça: <i>agenda da prefeita desta semana</i>.'],
      a: [{l: '📅 Abrir Agenda', go: GO.modulo('agenda_prefeita')}]},
    {id: 'auditoria', cat: 'Telas especiais', ic: '📋', t: 'Auditoria da Defesa Civil (questionários TCE-PE ICM)',
      k: 'auditoria defesa civil questionario questionarios tce icm risco riscos protecao levantamento diagnostico',
      pode: () => typeof W.openDefesaQuestionarios === 'function' && (isAdmin() || !!secNome(/^defesa civil$/)),
      p: ['Abra a secretaria <b>Defesa Civil</b> e toque em <b>📋 AUDITORIA</b>.', 'Responda os questionários do TCE-PE (ICM): diagnóstico de riscos e estrutura operacional. O que você salvar fica guardado para continuar depois.'],
      a: [{l: '📋 Abrir Auditoria', go: GO.defesa}]},
    {id: 'agua', cat: 'Telas especiais', ic: '💧', t: 'Locais de captação de água (Agricultura)',
      k: 'captacao agua ponto pontos local locais caminhao pipa abastecer rota mapa agricultura',
      pode: () => typeof W.renderWaterCollectionPoints === 'function' && (isAdmin() || !!secNome(/agricultura/)),
      p: ['Abra a secretaria de <b>Agricultura</b> e toque em <b>💧 Locais de Captação de Água</b>.', 'Cada ponto tem fotos, referência, mapa e rota para os caminhões-pipa.'],
      a: [{l: '💧 Abrir Captação de água', go: GO.agua}]},
    {id: 'areas', cat: 'Telas especiais', ic: '🗂️', t: 'Eventos, projetos, obras, RH, cadastros e aluguéis',
      k: 'eventos evento projetos projeto obras obra infraestrutura cisterna barragem rh emprego comissionado cadastros associacao lideranca alugueis aluguel imovel',
      pode: () => ['eventos', 'projetos', 'obras', 'rh', 'cadastros', 'alugueis'].some(modVis),
      p: ['Essas áreas ficam no menu. Cada uma tem seus grupos, e cada grupo funciona igual: lançar, editar, foto, PDF.',
        'Aqui no chat, escreva o nome do que procura (por exemplo <i>obras de cisterna</i>) e eu acho para você.'],
      a: [{l: '🎪 Eventos', go: GO.modulo('eventos'), pode: () => modVis('eventos')}, {l: '🚀 Projetos', go: GO.modulo('projetos'), pode: () => modVis('projetos')},
        {l: '🏗️ Obras', go: GO.modulo('obras'), pode: () => modVis('obras')}, {l: '👥 RH', go: GO.modulo('rh'), pode: () => modVis('rh')},
        {l: '📋 Cadastros', go: GO.modulo('cadastros'), pode: () => modVis('cadastros')}, {l: '🏠 Aluguéis', go: GO.modulo('alugueis'), pode: () => modVis('alugueis')}]},
    {id: 'robo', cat: 'Começar', ic: '🤖', t: 'Quem é o Pepe',
      k: '#robo quem e voce inteligencia artificial pepe telegram',
      p: ['Eu sou o Pepe. Estou aqui no site e também no Telegram: o mesmo assistente nos dois lugares.', 'Eu explico como usar o site, mostro onde fica cada botão, procuro qualquer palavra em tudo o que você pode ver e entrego relatórios com PDF.', 'Só mostro caminhos que o seu usuário pode abrir, e não guardo o que você pergunta.',
        'Não achei a resposta? Tente outras palavras, ou fale com quem administra o sistema.']}
  ];
  const allowed = e => { try { return !e.pode || e.pode(); } catch (_) { return false; } };
  ENTRIES.forEach(e => { e._tk = tokens(e.t + ' ' + e.k, false); e._title = tokens(e.t, false); });

  // ── lugares para "Ir direto para" (só o que a pessoa pode abrir) ──
  function places() {
    const list = [];
    const add = (ic, t, sub, go, kind, id) => list.push({ic, t, sub, go, kind, id, _n: norm(t + ' ' + sub)});
    add('🏠', 'Visão geral', 'Começo do site', GO.inicio, 'base');
    add('⌖', 'Mapa geral', 'Todos os pontos no mapa', GO.mapa, 'base');
    add('⌕', 'Buscar no sistema', 'Pessoas, grupos, lançamentos', () => GO.busca(), 'base');
    if (hasCamera()) add('📷', 'Registro de campo', 'Foto com localização', GO.campo, 'base');
    (S().secretarias || []).filter(s => s && s.demandas_ativa !== false && canSeeSec(s.id))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'))
      .forEach(s => add('🏛️', s.name, 'Secretaria', () => call('openSecretaryWorkspace', s.id), 'sec'));
    (W.MODULOS || []).filter(m => !['atendimentos', 'atividades'].includes(m.id) && canMod(m.id))
      .forEach(m => add(m.icon || '▦', m.label, m.desc || 'Área', m.id === 'contas' ? GO.contas : () => call('renderModulo', m.id), 'mod'));
    myGroups().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'))
      .forEach(g => add('📁', g.name, ['Grupo', homeSec(g)].filter(Boolean).join(' · '), () => call('openActivity', g.id), 'grp', g.id));
    add('☏', 'Contatos', 'Telefones e contatos', GO.contatos, 'cad');
    add('♙', 'Responsáveis', 'Pessoas responsáveis', GO.responsaveis, 'cad');
    if (S().canViewTrash) add('♻', 'Lixeira', 'Recuperar o que foi excluído', GO.lixeira, 'cad');
    if (isAdmin()) add('⚙', 'Administração', 'Usuários e permissões', GO.adm, 'cad');
    if (isAdmin() && typeof W.openWhatsappAvisos === 'function') add('🔔', 'Avisos', 'Telegram e resumos', GO.avisos, 'cad');
    return list;
  }
  // Raiz da palavra: "luminaria" acha "iluminação", "solicitacao" acha "solicitações".
  const root = w => (w.length >= 7 ? w.slice(0, w.length - 3) : w.length >= 5 ? w.slice(0, 5) : w);
  // Palavras do dia a dia que levam a nomes de grupos (ex.: "lâmpada" → "luminárias", "iluminação").
  const PLACE_SYN = {lampada: 'lumin', lampadas: 'lumin', poste: 'lumin', postes: 'lumin', luz: 'lumin', luzes: 'lumin', refletor: 'lumin', buraco: 'pavim', asfalto: 'pavim', calcamento: 'calcad', lixo: 'limpez', entulho: 'limpez', agua: 'abastec', remedio: 'medicament', consulta: 'saude', exame: 'saude', escola: 'educac', merenda: 'educac'};
  function wordHit(n, w) {
    if (n.includes(w)) return 1;
    if (PLACE_SYN[w] && n.includes(PLACE_SYN[w])) return .8;
    if (w.length >= 5 && n.includes(root(w))) return .8;
    if (w.length >= 5 && n.split(' ').some(x => near(x, w))) return .7;
    return 0;
  }
  // loose: vale achar parte das palavras (perguntas livres). Sem loose: todas as palavras (filtro da lista).
  function placeMatches(q, list = places(), loose = false) {
    const words = norm(q).split(' ').filter(w => w && !STOP.has(w));
    if (!words.length) return [];
    const strong = words.filter(w => w.length >= 4 && !CANON[w] && !CANON[root(w)]);
    return list.map(p => {
      const n = p._n; let hit = 0, strongHit = 0;
      words.forEach(w => { const h = wordHit(n, w); hit += h; if (h && strong.includes(w)) strongHit += h; });
      const s = hit / words.length + (norm(p.t).startsWith(words[0]) ? .2 : 0);
      const ok = loose ? (strong.length ? strongHit >= .7 : s >= .99) : s >= .99;
      return {p, s: s + strongHit, ok};
    }).filter(x => x.ok).sort((a, b) => b.s - a.s || a.p.t.length - b.p.t.length).map(x => x.p);
  }

  // ── busca nas respostas ──────────────────────────────────────
  function answer(q, min = 3) {
    const tk = tokens(q);
    if (!tk.size) return [];
    return ENTRIES.filter(allowed).map(e => {
      let s = 0;
      tk.forEach(t => {
        if (t.startsWith('#')) { if (e._tk.has(t)) s += OBJ.has(t) ? 2 : 5; }
        else if (e._title.has(t)) s += 3;
        else if (e._tk.has(t)) s += 2;
        else if (!t.startsWith('#') && t.length >= 5 && [...e._tk].some(x => !x.startsWith('#') && near(x, t))) s += 1;
      });
      return {e, s};
    }).filter(x => x.s >= min).sort((a, b) => b.s - a.s).map(x => x.e);
  }

  // ── montagem da tela ─────────────────────────────────────────
  let fab, ov, win, chat, side, input, lastFocus = null, built = false;

  function buildFab() {
    fab = D.createElement('button');
    fab.type = 'button';
    fab.className = 'ajr-fab' + (reduce() ? '' : ' ajr-anim');
    fab.hidden = true;
    fab.setAttribute('aria-label', 'Precisa de ajuda? Falar com o Pepe, o assistente do site');
    fab.setAttribute('aria-haspopup', 'dialog');
    fab.innerHTML = `<span class="ajr-fab-bubble">PRECISA DE AJUDA?</span><span class="ajr-fab-bot">${botSvg()}</span>`;
    fab.addEventListener('click', () => open());
    D.body.appendChild(fab);
  }

  function buildPanel() {
    if (built) return;
    built = true;
    ov = D.createElement('div');
    ov.className = 'ajr-ov';
    ov.hidden = true;
    ov.innerHTML = `<div class="ajr-win" role="dialog" aria-modal="true" aria-labelledby="ajr-title" data-tab="chat">
      <header class="ajr-head ajr-head--chat${reduce() ? '' : ' ajr-anim'}">
        <div class="ajr-head-bot">${botSvg()}</div>
        <div class="ajr-head-copy"><h2 id="ajr-title">Pepe</h2>
          <p class="ajr-status"><i aria-hidden="true"></i> Online · responde na hora</p></div>
        <button type="button" class="ajr-close" data-ajr="close" aria-label="Fechar o Pepe">✕ <span>Fechar</span></button>
      </header>
      <nav class="ajr-tabs" role="tablist" aria-label="Partes do Pepe">
        <button type="button" class="ajr-tab" role="tab" data-tab="chat" aria-selected="true">💬 Conversa</button>
        <button type="button" class="ajr-tab" role="tab" data-tab="atalhos" aria-selected="false">⚡ Atalhos</button>
      </nav>
      <div class="ajr-body">
        <section class="ajr-chat" aria-live="polite" aria-label="Conversa com o Pepe"></section>
        <section class="ajr-menu" aria-label="Atalhos do Pepe"></section>
        <aside class="ajr-side" aria-label="Assuntos e lugares"></aside>
        <button type="button" class="ajr-novas" data-ajr="fim" hidden>⬇ Mensagens novas</button>
      </div>
      <form class="ajr-ask" autocomplete="off">
        <textarea class="ajr-campo" rows="1" enterkeyhint="send" autocomplete="off" autocorrect="on" spellcheck="true" aria-label="Escreva sua dúvida" placeholder="Escreva aqui. Ex.: relatório deste mês"></textarea>
        ${speech() ? '<button type="button" class="ajr-btn soft ajr-mic" data-ajr="mic" aria-label="Falar a dúvida" title="Falar a dúvida">🎤</button>' : ''}
        <button type="submit" class="ajr-btn send" aria-label="Perguntar">➤ <span>Perguntar</span></button>
      </form></div>`;
    D.body.appendChild(ov);
    win = ov.querySelector('.ajr-win');
    chat = ov.querySelector('.ajr-chat');
    side = ov.querySelector('.ajr-side');
    input = ov.querySelector('.ajr-ask .ajr-campo');
    ov.addEventListener('click', ev => {
      if (ev.target === ov) return close();
      const b = ev.target.closest('[data-ajr],[data-tab],[data-entry],[data-act],[data-place],[data-pick],[data-create],[data-rel],[data-ex]');
      if (!b || !ov.contains(b) || b === win) return;
      if (b.dataset.ajr === 'close') return close();
      if (b.dataset.ajr === 'dicas') { setTab('chat'); return dicas(); }
      if (b.dataset.ajr === 'tour') { setTab('chat'); return tour(); }
      if (b.dataset.ajr === 'mic') return listen(b);
      if (b.dataset.ajr === 'rel') { setTab('chat'); return pedirRelatorio(); }
      if (b.dataset.ajr === 'inicio') { setTab('chat'); return greet(true); }
      if (b.dataset.rel) { setTab('chat'); return relClick(b); }
      if (b.dataset.ajr === 'fim') return fimDaConversa(true);
      if (b.dataset.ex) { setTab('chat'); return ask(b.dataset.ex); }
      if (b.dataset.tab) return setTab(b.dataset.tab);
      if (b.dataset.entry) { setTab('chat'); return showEntry(b.dataset.entry, true); }
      if (b.dataset.act) return runAction(b.dataset.act);
      if (b.dataset.place) return goPlace(b.dataset.place);
      if (b.dataset.pick) return pickGroup(b.dataset.pick);
      if (b.dataset.create) return createIn(b.dataset.create);
    });
    const form = ov.querySelector('.ajr-ask');
    form.addEventListener('submit', ev => { ev.preventDefault(); send(); });
    form.querySelector('.send').addEventListener('click', ev => { ev.preventDefault(); send(); });
    // Campo de várias linhas (textarea): o Brave/Chrome não põe a barra de senha/cartão/endereço em cima do teclado,
    // que era o que escondia o campo. Enter envia; Shift+Enter quebra a linha.
    input.addEventListener('input', () => { form.classList.remove('is-empty'); form.querySelector('.ajr-ask-hint')?.remove(); crescer(); });
    input.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); send(); } });
    // Conversa rolada para cima: aparece "⬇ Mensagens novas" para voltar ao fim.
    chat.addEventListener('scroll', () => { const longe = chat.scrollHeight - chat.scrollTop - chat.clientHeight > 160; ov.querySelector('.ajr-novas').hidden = !longe; }, {passive: true});
    // Teclado do celular: a janela do Pepe encolhe junto com a parte visível da tela, e o campo de escrever fica sempre à vista.
    const vv = W.visualViewport;
    if (vv) { vv.addEventListener('resize', acompanhar); vv.addEventListener('scroll', acompanhar); }
    W.addEventListener('resize', acompanhar);
    // Ao tocar no campo, a janela segue o teclado quadro a quadro até ele terminar de abrir (inclusive depois de um PDF).
    input.addEventListener('focus', () => { acompanhar(1400); setTimeout(fimDaConversa, 160); });
    input.addEventListener('pointerdown', () => acompanhar(1400));
    input.addEventListener('blur', () => acompanhar(700));
    // Voltando da aba do PDF (ou de outro app), a janela se ajusta de novo à tela.
    D.addEventListener('visibilitychange', () => { if (!D.hidden) acompanhar(900); });
    W.addEventListener('pageshow', () => acompanhar(900));
    ov.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { if (W.pdfViewerAberto?.()) return; ev.preventDefault(); close(); return; }
      if (ev.key === 'Tab') trapFocus(ev);
    });
  }

  function setTab(tab) {
    const era = win.dataset.tab;
    win.dataset.tab = tab;
    ov.querySelectorAll('.ajr-tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === tab || (tab === 'ir' && t.dataset.tab === 'atalhos'))));
    if (tab === 'atalhos') renderMenu();
    if (tab === 'ir') side.querySelector('.ajr-filter')?.focus({preventScroll: true});
    if (tab === 'chat' && era !== 'chat') fimDaConversa();
  }
  // A janela acompanha a parte visível da tela (o teclado do celular não esconde mais o campo de escrever).
  function caber() {
    if (!ov || ov.hidden) return;
    const vv = W.visualViewport;
    if (!vv || !matchMedia('(max-width:640px)').matches) { ov.style.removeProperty('height'); ov.style.removeProperty('top'); return; }
    const topo = Math.max(0, vv.offsetTop), alto = Math.round(vv.height);
    ov.style.top = Math.round(topo) + 'px';
    ov.style.height = alto + 'px';
    // Conferência final: se o campo ainda passa da parte visível (barra do teclado que o navegador não conta), encolhe.
    const form = ov.querySelector('.ajr-ask');
    if (!form || ov.querySelector('.ajr-win')?.dataset.tab === 'ir') return;
    const sobra = form.getBoundingClientRect().bottom - (topo + vv.height);
    if (sobra > 1) ov.style.height = Math.max(200, alto - Math.ceil(sobra)) + 'px';
  }
  // Repete caber() a cada quadro por um tempo: o teclado abre em etapas e o navegador nem sempre avisa a última.
  let ateQuando = 0, girando = false;
  function acompanhar(ms) {
    caber();
    ateQuando = Math.max(ateQuando, performance.now() + (typeof ms === 'number' ? ms : 500));
    if (girando) return;
    girando = true;
    const passo = () => { caber(); if (performance.now() < ateQuando && ov && !ov.hidden) requestAnimationFrame(passo); else girando = false; };
    requestAnimationFrame(passo);
  }
  function crescer() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight + 2, 120) + 'px';
  }
  function fimDaConversa(suave) {
    if (!chat) return;
    requestAnimationFrame(() => { chat.scrollTo({top: chat.scrollHeight, behavior: suave && !reduce() ? 'smooth' : 'auto'}); });
  }
  // Aba "⚡ Atalhos": as opções prontas ficam aqui, e a conversa fica com a tela toda.
  function renderMenu() {
    const menu = ov.querySelector('.ajr-menu');
    menu.innerHTML = `<div class="ajr-menu-in">
      <h3 class="ajr-menu-t">O que você quer fazer?</h3>
      ${gestos()}
      <h3 class="ajr-menu-t">✍️ Toque para perguntar</h3>
      ${exemplos()}
      <h3 class="ajr-menu-t">Conversa</h3>
      <div class="ajr-quick"><button type="button" class="ajr-chip ajr-chip--big" data-ajr="inicio"><span aria-hidden="true">🏠</span> Recomeçar do início</button></div>
      <p class="ajr-here-line">📍 Você está em: <b>${esc(hereText())}</b></p>
    </div>`;
  }
  function trapFocus(ev) {
    const els = [...win.querySelectorAll('button,input,[tabindex]:not([tabindex="-1"])')].filter(visible);
    if (!els.length) return;
    const first = els[0], last = els[els.length - 1];
    if (ev.shiftKey && D.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && D.activeElement === last) { ev.preventDefault(); first.focus(); }
  }

  function hereText() {
    const trail = D.querySelector('#content > .nav-trail ol');
    const txt = trail ? [...trail.querySelectorAll('li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' › ') : '';
    if (txt) return txt;
    const map = {mod: 'Visão geral', map: 'Mapa geral', adm: 'Administração', secr: 'Secretarias', resp: 'Responsáveis', cont: 'Contatos', trash: 'Lixeira', 'supabase-status': 'Status do Supabase'};
    return map[W.__currentView] || (D.title || '').split(' — ')[0] || 'Visão geral';
  }

  // ── mensagens ────────────────────────────────────────────────
  const actsStore = new Map();
  let actSeq = 0;
  function actBtn(a, cls = '') {
    const id = 'a' + (++actSeq);
    actsStore.set(id, a);
    return `<button type="button" class="ajr-btn ${cls}" data-act="${id}">${esc(a.l)}</button>`;
  }
  function botMsg(html) {
    const el = D.createElement('div');
    el.className = 'ajr-msg';
    el.innerHTML = `<div class="ajr-msg-av">${botSvg()}</div><div class="ajr-card">${html}</div>`;
    chat.appendChild(el);
    showMsg(el);
    return el;
  }
  function showMsg(el) {
    const go = () => {
      if (!el.isConnected) return;
      const top = el.getBoundingClientRect().top - chat.getBoundingClientRect().top + chat.scrollTop - 8;
      chat.scrollTop = Math.max(0, Math.min(top, chat.scrollHeight - chat.clientHeight));
    };
    go(); requestAnimationFrame(go); setTimeout(go, 160); setTimeout(go, 420);
    acompanhar(500);
  }
  function meMsg(text) {
    const el = D.createElement('div');
    el.className = 'ajr-msg me';
    el.innerHTML = `<div class="ajr-card">${esc(text)}</div>`;
    chat.appendChild(el);
    showMsg(el);
  }
  const chip = e => `<button type="button" class="ajr-chip" data-entry="${e.id}">${e.ic} ${esc(e.t)}</button>`;
  const chips = list => `<div class="ajr-chips">${list.map(chip).join('')}</div>`;

  function entryHtml(e) {
    const steps = (e.p || []).map(p => (typeof p === 'function' ? p() : p)).filter(Boolean);
    const acts = (e.a || []).filter(a => { try { return !a.pode || a.pode(); } catch (_) { return false; } });
    return res(e.ic, 'COMO FAZER', esc(e.t), (steps.length > 1 ? `<ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>` : `<p>${steps[0] || ''}</p>`) +
      (acts.length ? `<div class="ajr-actions">${acts.map((a, i) => actBtn(a, i ? 'soft' : '')).join('')}</div>` : ''), 'help');
  }
  function showEntry(id, asQuestion) {
    const e = ENTRIES.find(x => x.id === id);
    if (!e || !allowed(e)) return;
    if (asQuestion) meMsg(e.t);
    botMsg(entryHtml(e));
  }

  // Respostas rápidas (estilo chat): o que a pessoa mais procura, um toque em cada.
  function gestos() {
    const g = [
      {ic: '📊', v: 'Pedir um relatório', attr: `data-ajr="rel"`, main: true},
      {ic: '🔎', v: 'Achar alguém ou um pedido', attr: `data-entry="buscar"`},
      allowed(ENTRIES.find(e => e.id === 'criar')) ? {ic: '➕', v: 'Fazer um lançamento', attr: `data-entry="criar"`} : null,
      {ic: '🧭', v: 'Ir para uma área', attr: `data-tab="ir"`},
      {ic: '💡', v: 'Entender esta tela', attr: `data-ajr="dicas"`},
      {ic: '▶', v: 'Tour desta tela', attr: `data-ajr="tour"`}
    ].filter(Boolean);
    return `<div class="ajr-quick" role="group" aria-label="Escolha uma opção">${g.map(x => `<button type="button" class="ajr-chip ajr-chip--big${x.main ? ' is-main' : ''}" ${x.attr}><span aria-hidden="true">${x.ic}</span> ${esc(x.v)}</button>`).join('')}</div>`;
  }
  // Cartão de resultado: faixa colorida, rótulo e título grandes, para ser entendido na hora.
  const res = (ic, kicker, title, body, tone = '') => `<div class="ajr-res${tone ? ' ajr-res--' + tone : ''}"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">${ic}</span><div><small>${kicker}</small><h4>${title}</h4></div></div>${body}</div>`;
  // Exemplos com os grupos da própria pessoa (os mais movimentados).
  function exemploCurto() {
    const g = workGroups()[0];
    return g ? `relatório de ${String(g.name || '').toLowerCase()} deste mês` : 'relatório deste mês';
  }
  function exemplos() {
    const n = new Map();
    (S().items || []).forEach(i => n.set(i.atividade_id, (n.get(i.atividade_id) || 0) + 1));
    const top = workGroups().sort((a, b) => (n.get(b.id) || 0) - (n.get(a.id) || 0)).slice(0, 2).map(g => String(g.name || '').toLowerCase()).filter(Boolean);
    const ex = [top[0] ? `relatório de ${top[0]}` : 'relatório deste mês', top[1] ? `pendentes de ${top[1]} deste mês em PDF` : 'pendentes deste mês em PDF', 'como concluir um pedido'];
    return `<div class="ajr-examples">${ex.map(t => `<button type="button" class="ajr-ex" data-ex="${esc(t)}">“${esc(t)}”</button>`).join('')}</div>`;
  }
  function greet(again) {
    if (!again) chat.innerHTML = '';
    botMsg(`<h4>${esc(saudacao())}</h4>
      
      <p>Eu sou o <b>Pepe</b>, o assistente do site. <b>Como posso ajudar?</b></p>
      <p>Escreva aqui embaixo do seu jeito. Ex.: <i>“${esc(exemploCurto())}”</i>. Eu respondo na hora e entrego o <b>PDF com o timbre</b> aqui mesmo.</p>
      <p class="ajr-dica-atalhos">⚡ Prefere tocar? As opções prontas estão em <button type="button" class="ajr-link" data-tab="atalhos">Atalhos</button>, lá em cima.</p>
      <p class="ajr-here-line">📍 Você está em: <b>${esc(hereText())}</b></p>`);
  }
  // Relatórios (js/ajuda-relatorio.js): o robô só entrega a conversa e os botões.
  function relApi() {
    return {say: html => botMsg(html), me: meMsg, close, show: showMsg, contas: GO.contas, ask: q => ask(q)};
  }
  function pedirRelatorio() {
    meMsg('📊 Pedir um relatório');
    const r = W.ajudaRelatorio?.inicio?.();
    botMsg(r ? r.html : res('⏳', 'RELATÓRIO', 'Ainda estou carregando os relatórios', '<p>Espere alguns segundos e toque de novo em <b>📊 Relatório</b>.</p>', 'warn'));
  }
  function relClick(b) {
    try { W.ajudaRelatorio?.click?.(b, relApi()); }
    catch (err) { console.error('ajuda-robo', err); botMsg(res('⚠️', 'RELATÓRIO', 'Não consegui fazer isso agora', '<p>Tente de novo em alguns segundos.</p>', 'warn')); }
  }

  function renderSide(filter = '') {
    const cats = {};
    ENTRIES.filter(allowed).forEach(e => (cats[e.cat] = cats[e.cat] || []).push(e));
    const all = places();
    const shown = filter ? placeMatches(filter, all).slice(0, 30) : all.filter(p => p.kind !== 'grp');
    const nGroups = all.filter(p => p.kind === 'grp').length;
    const placesHtml = shown.length ? shown.map((p, i) => `<button type="button" class="ajr-place" data-place="${i}"><span class="ajr-place-ico" aria-hidden="true">${esc(p.ic)}</span><span class="ajr-place-txt"><b>${esc(p.t)}</b><small>${esc(p.sub)}</small></span><span class="ajr-place-go" aria-hidden="true">Ir ➜</span></button>`).join('')
      : `<p class="ajr-side-note">Nada com “${esc(filter)}” entre as áreas que você pode abrir.</p>`;
    side._places = shown;
    const keep = side.querySelector('.ajr-filter');
    const hadFocus = keep && D.activeElement === keep;
    side.innerHTML = `<button type="button" class="ajr-btn soft ajr-back" data-tab="chat">← Voltar à conversa</button><h3>🧭 Ir direto para</h3>
      <input class="ajr-filter" type="search" aria-label="Filtrar áreas e grupos" placeholder="Digite: saúde, pipa, contas…" value="${esc(filter)}">
      ${!filter && nGroups ? `<p class="ajr-side-note">Digite para achar também um dos seus ${nGroups} grupos.</p>` : ''}
      <div class="ajr-places">${placesHtml}</div>
      <h3>📚 Assuntos</h3>
      ${Object.entries(cats).map(([c, list]) => `<p class="ajr-side-note"><b>${esc(c)}</b></p>${chips(list)}`).join('')}`;
    const f = side.querySelector('.ajr-filter');
    f.addEventListener('input', () => renderSide(f.value));
    if (hadFocus) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
  }
  function goPlace(i) {
    const p = side._places?.[Number(i)] || chat._places?.[i];
    if (!p) return;
    if (p.ask) return ask(p.ask);
    close();
    setTimeout(() => p.go(), 40);
  }

  // ── perguntar ────────────────────────────────────────────────
  // Regra do Ricardo (12/12/2026): toda frase recebe resposta, para a pessoa nunca se sentir abandonada.
  function send() {
    const form = ov.querySelector('.ajr-ask');
    if (!input.value.trim()) {
      form.classList.add('is-empty');
      if (!form.querySelector('.ajr-ask-hint')) form.insertAdjacentHTML('afterbegin', '<p class="ajr-ask-hint" role="status">✍️ Escreva aqui embaixo o que você quer fazer. Ex.: como lançar um pedido</p>');
      input.focus({preventScroll: true});
      return;
    }
    ask(input.value);
  }
  function ask(q) {
    q = String(q || '').trim().slice(0, 300);
    if (!q) return;
    input.value = '';
    crescer();
    if (touch()) input.blur();
    setTab('chat');
    meMsg(q);
    const typing = botMsg('<span class="ajr-typing" aria-label="Pensando"><i></i><i></i><i></i></span>');
    setTimeout(() => {
      let out;
      try { out = reply(q); } catch (err) {
        console.error('ajuda-robo', err);
        out = `<h4>Entendi sua pergunta 🌿</h4><p>Não consegui montar a resposta agora. Você pode procurar direto no sistema:</p><div class="ajr-actions">${actBtn({l: `🔎 Procurar “${q.slice(0, 40)}”`, go: () => GO.busca(q)})}</div>${gestos()}`;
      }
      typing.querySelector('.ajr-card').innerHTML = typeof out === 'string' ? out : out.html;
      showMsg(typing);
      if (out && typeof out.after === 'function') { try { Promise.resolve(out.after(typing, relApi())).catch(err => console.error('ajuda-robo', err)); } catch (err) { console.error('ajuda-robo', err); } }
    }, reduce() ? 120 : 420);
  }

  const SMALL = [
    {re: /^(oi+|ola|opa|eai|e ai|bom dia|boa tarde|boa noite|hey|hello)( .*)?$/, f: () => `<h4>${esc(saudacao())} Que bom ter você aqui.</h4><p>Me diga o que você quer fazer, do seu jeito. Ou toque numa opção:</p>${gestos()}`},
    {re: /^(obrigad[oa]|valeu|vlw|brigad[oa]|muito obrigad[oa]|show|top|otimo|perfeito|beleza|blz|ok|certo|entendi)( .*)?$/, f: () => '<h4>Por nada! 🌿</h4><p>Estou aqui sempre que precisar. É só tocar em mim no canto da tela.</p>'},
    {re: /^(ajuda|socorro|help|nao sei|nao entendi|como funciona|me ajuda|ajude me)( .*)?$/, f: () => `<h4>Calma, eu te ajudo 🤝</h4><p>Escolha o que você quer fazer. Eu mostro o caminho na tela, passo a passo:</p>${gestos()}`}
  ];
  function placesHtml(pl, verb = 'Abrir ➜') {
    chat._places = chat._places || {};
    const rel = !!W.ajudaRelatorio;
    return `<div class="ajr-places ajr-hits">${pl.map(p => { const k = 'q' + (++actSeq); chat._places[k] = p; return `<div class="ajr-hit"><button type="button" class="ajr-place" data-place="${k}"><span class="ajr-place-ico" aria-hidden="true">${esc(p.ic)}</span><span class="ajr-place-txt"><b>${esc(p.t)}</b><small>${esc(p.sub)}</small></span><span class="ajr-place-go" aria-hidden="true">${verb}</span></button>${rel && p.kind === 'grp' && p.id ? `<button type="button" class="ajr-chip ajr-hit-rel" data-rel="grupo" data-g="${esc(p.id)}">📊 Relatório</button>` : ''}</div>`; }).join('')}</div>`;
  }
  // ── busca em tudo (pedido do Ricardo, 13/12/2026) ─────────────
  // Qualquer palavra ("João", "rua das flores", "pipa") mostra na hora tudo onde ela aparece: lugares, lançamentos,
  // subitens, contatos. Usa a mesma busca do topo do site (index.html → buscaGlobalResultados), que já respeita o login.
  const PERGUNTA = /^(como|onde|o que|oque|pra que|para que|por que|porque|posso|pode|da pra|da para|quero saber|qual|quais|me explica|explica|me ensina|ensina|tem como|e possivel)\b/;
  const PESSOAS = new Set(['contact', 'responsible', 'user', 'water']);
  const LANC = new Set(['item', 'subitem']);
  function buscarTudo(q) {
    try { return typeof W.buscaGlobalResultados === 'function' ? W.buscaGlobalResultados(q) || [] : []; }
    catch (err) { console.error('ajuda-robo busca', err); return []; }
  }
  const mark = (txt, q) => { try { return typeof W.destacarBusca === 'function' ? W.destacarBusca(txt, q) : esc(txt); } catch (_) { return esc(txt); } };
  const feito = d => d && (d.concluded == 1 || norm(d.status) === 'concluido');
  // Campo onde a palavra apareceu, quando a busca do topo não diz (ex.: "Solicitante", que o site guarda à parte).
  const PULA = /^(id|atividade_id|item_id|secretaria_id|parent_type|order_num|status|concluded|description|name|created_at|updated_at|start_date|deadline_date|conclusion_date|sync_at|extra_fields|.*_url|.*_at)$|^(show_|item_show_|sub_show_|default_|geo_|pipa_|import_|_)|cpf|telefone|fone|celular|whats|senha|e ?mail|nascimento/i;
  function ondeAchou(e, q) {
    const ts = norm(q).split(' ').filter(t => t.length > 1);
    if (!ts.length || !e.data) return null;
    const ex = (() => { try { return typeof e.data.extra_fields === 'string' ? JSON.parse(e.data.extra_fields) : e.data.extra_fields || {}; } catch (_) { return {}; } })();
    for (const [k, v] of [...Object.entries(e.data), ...Object.entries(ex)]) {
      if (PULA.test(k) || v == null || typeof v === 'object' || typeof v === 'boolean') continue;
      const txt = String(v).trim();
      if (!txt || /^https?:/i.test(txt) || !ts.some(t => norm(txt).includes(t))) continue;
      return {label: k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), html: mark(txt.length > 120 ? txt.slice(0, 119) + '…' : txt, q)};
    }
    return null;
  }
  // Converte os resultados em linhas tocáveis: lugares (áreas, secretarias, grupos), lançamentos e pessoas.
  function separar(found, pl) {
    const ja = new Set(pl.map(p => p.kind === 'grp' && p.id ? 'g:' + p.id : 'n:' + norm(p.t)));
    const lugares = [], lanc = [], pessoas = [];
    for (const e of found) {
      const abrir = () => (typeof W.abrirEntradaBusca === 'function' ? W.abrirEntradaBusca(e) : GO.busca(e.title));
      if (LANC.has(e.type)) lanc.push(e);
      else if (PESSOAS.has(e.type)) pessoas.push(e);
      else {
        const key = e.type === 'group' ? 'g:' + e.data?.id : 'n:' + norm(e.title);
        if (ja.has(key)) continue;
        ja.add(key);
        lugares.push({ic: e.type === 'group' ? '📁' : e.type === 'secretary' ? '🏛️' : (e.icon || '▦'), t: e.title,
          sub: e.type === 'group' ? ['Grupo', e.secretaryName].filter(Boolean).join(' · ') : e.type === 'secretary' ? 'Secretaria' : 'Área do sistema',
          go: abrir, kind: e.type === 'group' ? 'grp' : e.type, id: e.type === 'group' ? e.data?.id : undefined});
      }
    }
    return {lugares, lanc, pessoas};
  }
  function linhasHtml(list, q, tipo) {
    chat._places = chat._places || {};
    return `<div class="ajr-places ajr-hits ajr-found">${list.map(e => {
      const k = 'q' + (++actSeq);
      chat._places[k] = {go: () => (typeof W.abrirEntradaBusca === 'function' ? W.abrirEntradaBusca(e) : GO.busca(q))};
      const onde = (e.crumbs && e.crumbs.length ? e.crumbs.slice(-2) : [e.context]).filter(Boolean).map(esc).join(' › ');
      const campo = (e.foundIn || [])[0] || ondeAchou(e, q);
      const pill = tipo === 'lanc' ? (feito(e.data) ? '<span class="ajr-pill ok">Concluído</span>' : '<span class="ajr-pill wait">Aguardando</span>') : '';
      const ic = tipo === 'lanc' ? (e.type === 'subitem' ? '↳' : '📝') : e.type === 'water' ? '💧' : e.type === 'user' ? '🧑‍💼' : '👤';
      return `<div class="ajr-hit"><button type="button" class="ajr-place" data-place="${k}"><span class="ajr-place-ico" aria-hidden="true">${ic}</span><span class="ajr-place-txt"><b>${mark(String(e.title || '').slice(0, 120), q)}</b>${campo ? `<small class="ajr-found-in"><em>${esc(campo.label)}:</em> ${campo.html}</small>` : ''}<small>${onde}${pill ? ' ' + pill : ''}</small></span><span class="ajr-place-go" aria-hidden="true">Abrir ➜</span></button></div>`;
    }).join('')}</div>`;
  }
  // ── busca no banco inteiro (pedido do Ricardo, 13/12/2026: "tudo tudo tudo cada parte e cantinho do site") ──
  // A busca do topo só olha o que já está carregado na tela. O Pepe também pergunta ao banco (pms_busca_site), que
  // procura em TODAS as tabelas que têm espaço (tabela nova entra sozinha), no plano anual e nos extintores, sempre
  // só no que o login vê. Todas as palavras precisam aparecer, em qualquer ordem, sem ligar para acento ou maiúscula.
  const VAZIAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas', 'um', 'uma', 'por', 'pra', 'para', 'com', 'me', 'mostra', 'mostre', 'procura', 'procure', 'buscar', 'busca', 'achar', 'ache', 'onde', 'tem', 'quem']);
  const termosDe = q => [...new Set(norm(q).split(' ').filter(w => w && !VAZIAS.has(w)))].slice(0, 8);
  const FONTE = {items: ['📝', 'Lançamento', 'Lançamentos'], subitems: ['↳', 'Lançamento', 'Lançamentos'], contatos: ['☎️', 'Contato', 'Contatos'],
    responsaveis: ['👤', 'Responsável', 'Responsáveis'], secretarias: ['🏛️', 'Secretaria', 'Secretarias'], water_collection_points: ['💧', 'Captação de água', 'Captações de água'],
    extintores: ['🧯', 'Extintor', 'Extintores'], plano_itens: ['🎯', 'Plano anual', 'Plano anual'], contas: ['💰', 'Conta', 'Contas'], anexos: ['📎', 'Anexo', 'Anexos'],
    estoque: ['📦', 'Estoque', 'Estoque'], requisicoes: ['📦', 'Requisição', 'Requisições'], galeria: ['📷', 'Foto', 'Fotos'], chamados: ['📞', 'Chamado', 'Chamados']};
  const TITULOS = ['description', 'nome', 'name', 'titulo', 'descricao', 'acao', 'produto', 'local_nome', 'inventory_code', 'numero', 'file_name', 'arquivo'];
  const tituloDe = r => { for (const k of TITULOS) if (r[k] != null && String(r[k]).trim()) return String(r[k]).trim(); return ''; };
  // Mais perto do que a pessoa escreveu vem primeiro: nome igual, depois começando igual, depois contendo.
  function pesoDe(titulo, q) {
    const t = norm(titulo), f = termosDe(q).join(' '), ts = termosDe(q);
    if (!t) return 10;
    if (t === norm(q) || t === f) return 100;
    if (t.startsWith(norm(q)) || t.startsWith(f)) return 90;
    if (t.includes(norm(q)) || t.includes(f)) return 80;
    // todas as palavras no nome: quanto mais o nome é só elas, mais perto ("João Neto" antes de "João da Silva Neto")
    return ts.every(w => t.includes(w)) ? 60 + Math.round(10 * Math.min(1, ts.join('').length / t.replace(/ /g, '').length)) : 30;
  }
  async function buscarServidor(q) {
    const ts = termosDe(q);
    if (!ts.length || typeof W.db?.rpc !== 'function') return null;
    try {
      const {data, error} = await W.db.rpc('pms_busca_site', {p_termos: ts});
      if (error) throw error;
      return data && Array.isArray(data.linhas) ? data : null;
    } catch (err) { console.warn('Pepe busca geral', err?.message || err); return null; }
  }
  function abrirLinha(l) {
    const r = l.row || {}, f = l.fonte;
    const entrada = {contatos: 'contact', responsaveis: 'responsible', secretarias: 'secretary', water_collection_points: 'water'}[f];
    if (entrada && typeof W.abrirEntradaBusca === 'function') return W.abrirEntradaBusca({type: entrada, data: r});
    if ((f === 'items' || f === 'subitems') && typeof W.revealRecord === 'function') return W.revealRecord(f, r.id);
    if (f === 'extintores') return call('renderModulo', 'extintores');
    if (f === 'plano_itens') return call('openPlanoAnual');
    if (r.atividade_id) return call('openActivity', r.atividade_id);
    return GO.busca(tituloDe(r));
  }
  // Campo onde as palavras apareceram (sem os pessoais: o banco já tira CPF, telefone, e-mail…).
  function campoDe(r, q) {
    const ts = termosDe(q), ex = (() => { try { return typeof r.extra_fields === 'string' ? JSON.parse(r.extra_fields) : r.extra_fields || {}; } catch (_) { return {}; } })();
    for (const [k, v] of [...Object.entries(r), ...Object.entries(ex || {})]) {
      if (TITULOS.includes(k) || PULA.test(k) || v == null || typeof v === 'object' || typeof v === 'boolean') continue;
      const txt = String(v).trim();
      if (!txt || /^https?:/i.test(txt) || !ts.some(t => norm(txt).includes(t))) continue;
      return {label: k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), html: mark(txt.length > 120 ? txt.slice(0, 119) + '…' : txt, q)};
    }
    return null;
  }
  function grupoNome(id) { const g = (S().secs || []).find(x => x.id === id); return g ? g.name || '' : ''; }
  // Linhas que o banco achou e a tela ainda não mostrou, juntas por tipo, a mais parecida primeiro.
  function extrasHtml(linhas, q) {
    chat._places = chat._places || {};
    const por = new Map();
    for (const l of linhas) { const t = tituloDe(l.row || {}) || 'Registro sem nome'; const p = pesoDe(t, q) + (Number(l.row?.concluded) === 1 ? 0 : 1); (por.get(l.fonte) || por.set(l.fonte, []).get(l.fonte)).push({l, t, p}); }
    const blocos = [...por.entries()].map(([f, list]) => [f, list.sort((a, b) => b.p - a.p)]).sort((a, b) => b[1][0].p - a[1][0].p);
    return blocos.map(([f, list]) => {
      const [ic, um, varios] = FONTE[f] || ['🗂️', 'Registro', 'Outros registros'];
      return `<h5 class="ajr-found-h">${ic} ${esc(list.length === 1 ? um : varios)}</h5><div class="ajr-places ajr-hits ajr-found">${list.slice(0, 5).map(({l, t}) => {
        const k = 'q' + (++actSeq), r = l.row || {};
        chat._places[k] = {go: () => abrirLinha(l)};
        const campo = campoDe(r, q);
        const onde = [r._ano ? 'Plano ' + r._ano : '', r.atividade_id ? grupoNome(r.atividade_id) : '', r.cargo, r.setor].filter(Boolean).map(esc).join(' · ');
        return `<div class="ajr-hit"><button type="button" class="ajr-place" data-place="${k}"><span class="ajr-place-ico" aria-hidden="true">${ic}</span><span class="ajr-place-txt"><b>${mark(t.slice(0, 120), q)}</b>${campo ? `<small class="ajr-found-in"><em>${esc(campo.label)}:</em> ${campo.html}</small>` : ''}${onde ? `<small>${onde}</small>` : ''}</span><span class="ajr-place-go" aria-hidden="true">Abrir ➜</span></button></div>`;
      }).join('')}${list.length > 5 ? `<p class="ajr-small">E mais ${list.length - 5}.</p>` : ''}</div>`;
    }).join('');
  }
  const ONDE = 'lançamentos, subitens, áreas, grupos, contatos, responsáveis, secretarias, RH, plano anual, extintores, estoque, contas, anexos e todo o resto';
  // Depois que a resposta aparece, o Pepe pergunta ao banco e completa com o que a tela não tinha.
  function completarComBanco(q, jaIds, quieto = false) {
    return async (el) => {
      const card = el.querySelector('.ajr-card'), box = D.createElement('div');
      box.className = 'ajr-mais';
      box.innerHTML = quieto ? '' : '<p class="ajr-small">🔎 Procurando também em todas as outras partes do site…</p>';
      card.appendChild(box);
      const data = await buscarServidor(q);
      const novas = (data?.linhas || []).filter(l => !jaIds.has(String(l.row?.id)));
      if (!data) { box.remove(); return; }
      if (!novas.length) { if (quieto) box.remove(); else box.innerHTML = `<p class="ajr-small">✅ Conferi também ${esc(ONDE)}. Não tem mais nada com essas palavras.</p>`; return; }
      box.innerHTML = `<p class="ajr-found-sum" style="margin-top:12px">${quieto ? 'Também achei nos registros do site:' : 'Também achei em outras partes do site:'}</p>${extrasHtml(novas, q)}`;
      showMsg(el);
    };
  }
  // Nada na tela: pergunta ao banco antes de dizer que não achou. Se o banco também não achar, mostra onde procurou e palavras parecidas.
  function naoAcheiAinda(q, maybe) {
    return {
      html: res('🔎', 'PROCURANDO', `Procurando “${esc(q.slice(0, 60))}” em tudo 🌿`, '<p class="ajr-small">Um instante: estou olhando em todas as partes do site que você pode ver.</p>', 'info'),
      after: async (el) => {
        const card = el.querySelector('.ajr-card');
        const data = await buscarServidor(q);
        const linhas = data?.linhas || [];
        if (linhas.length) {
          card.innerHTML = res('🎯', 'ENCONTREI', `Achei “${esc(q.slice(0, 50))}”`, `<p class="ajr-found-sum">Achei <b>${linhas.length === 1 ? '1 registro' : linhas.length + ' registros'}</b> com <mark>${esc(q.slice(0, 60))}</mark>. Toque em <b>Abrir</b> para ir direto:</p>${extrasHtml(linhas, q)}`, 'found');
          showMsg(el); return;
        }
        if (!data) {
          card.innerHTML = res('🔎', 'NÃO ENCONTREI', `Entendi: “${esc(q.slice(0, 60))}” 🌿`, `
            <p>Procurei no que já está aberto aqui e não apareceu nada. Não consegui olhar o resto do site agora; confira a internet e tente de novo.</p>
            <div class="ajr-actions">${actBtn({l: '🔎 Procurar com outras palavras', go: () => GO.busca()})}</div>
            ${maybe.length ? `<p class="ajr-small" style="margin-top:10px">Talvez você queira:</p>${chips(maybe)}` : ''}
            <p class="ajr-small" style="margin-top:10px">Ou escolha o que quer fazer:</p>${gestos()}`, 'info');
          showMsg(el); return;
        }
        const sug = [...new Set(Object.values(data?.parecidas || {}).flat())].slice(0, 4);
        const ts = termosDe(q), sp = data?.parecidas || {};
        // troca cada palavra pela parecida mais próxima, quando houver ("nheto" → "neto")
        const troca = ts.some(t => (sp[t] || []).length) ? ts.map(t => (sp[t] || [])[0] || t).join(' ') : '';
        // Pepe esperto: já procura pela palavra certa (erro de digitação) e, se nada, pelo singular/plural e por sinônimos.
        const tentativas = [...(troca ? [[troca, avisoTypo(q, troca)]] : []), ...outrasFormas(q).map(f => [f, avisoOutra(q, f)])];
        for (const [alt, aviso] of tentativas.slice(0, 5)) {
          const loc = buscarTudo(alt);
          if (loc.length) {
            const pl2 = placeMatches(alt, places(), true).slice(0, 4);
            el.querySelector('.ajr-card').innerHTML = tudoHtml(alt, pl2, separar(loc, pl2), loc.length, [], aviso);
            showMsg(el); await completarComBanco(alt, new Set(loc.map(e => String(e.data?.id))), true)(el); return;
          }
          const srv = await buscarServidor(alt);
          if (srv?.linhas?.length) {
            card.innerHTML = res('🎯', 'ENCONTREI', `Achei “${esc(alt.slice(0, 50))}”`, `${aviso}<p class="ajr-found-sum">Achei <b>${srv.linhas.length === 1 ? '1 registro' : srv.linhas.length + ' registros'}</b> com <mark>${esc(alt.slice(0, 60))}</mark>. Toque em <b>Abrir</b> para ir direto:</p>${extrasHtml(srv.linhas, alt)}`, 'found');
            showMsg(el); return;
          }
        }
        chat._places = chat._places || {};
        const botoes = [...new Set([troca, ...sug].filter(Boolean))].slice(0, 4).map(s => { const k = 'q' + (++actSeq); chat._places[k] = {ask: s}; return `<button type="button" class="ajr-chip" data-place="${k}">🔎 ${esc(s)}</button>`; }).join('');
        card.innerHTML = res('🔎', 'NÃO ENCONTREI', `Entendi: “${esc(q.slice(0, 60))}”. Procurei em tudo 🌿`, `
          <p>Olhei em ${esc(ONDE)}, tudo o que o seu login pode ver, e não apareceu nada com todas essas palavras.</p>
          ${botoes ? `<p class="ajr-small">Será que você quis dizer:</p><div class="ajr-chips">${botoes}</div>` : '<p class="ajr-small">Tente só uma parte do nome ou confira a digitação.</p>'}
          <div class="ajr-actions">${actBtn({l: '🔎 Procurar com outras palavras', go: () => GO.busca()})}</div>
          ${maybe.length ? `<p class="ajr-small" style="margin-top:10px">Se a dúvida é como usar o site:</p>${chips(maybe)}` : ''}
          <p class="ajr-small" style="margin-top:10px">Ou escolha o que quer fazer:</p>${gestos()}`, 'info');
        showMsg(el);
      }
    };
  }
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  // ── Pepe esperto (Ricardo, 14/12/2026): erro de digitação, plural e sinônimos ──
  // "postez" → "postes": troca cada palavra que não existe no site pela mais parecida que existe (palavra solta ou frase).
  function distancia(a, b, lim) {
    if (Math.abs(a.length - b.length) > lim) return lim + 1;
    let ant2 = null, ant = Array.from({length: b.length + 1}, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let min = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(cur[j - 1] + 1, ant[j] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (ant2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], ant2[j - 2] + 1); // letras trocadas: "psotes"
        min = Math.min(min, cur[j]);
      }
      if (min > lim) return lim + 1;
      ant2 = ant; ant = cur;
    }
    return ant[b.length];
  }
  function palavrasDoSite() {
    try { const m = W.buscaGlobalPalavras?.(); if (m && m.size) return m; } catch (_) {}
    const m = new Map();
    for (const p of places()) for (const w of norm(p.t).split(' ')) if (w.length >= 3) m.set(w, (m.get(w) || 0) + 1);
    return m;
  }
  // Devolve a frase corrigida ou '' quando todas as palavras já existem no site.
  function corrigirFrase(q, vocab = palavrasDoSite(), extra = {}) {
    const ws = norm(q).split(' ').filter(Boolean);
    if (!ws.length || !vocab.size) return '';
    const lista = [...vocab.keys()];
    let mudou = false;
    const out = ws.map(w => {
      if (w.length < 4 || VAZIAS.has(w) || /^\d+$/.test(w) || vocab.has(w)) return w;
      if (extra[w]?.length) { mudou = true; return extra[w][0]; }
      if (lista.some(x => x.startsWith(w) || (w.length >= 5 && x.includes(w)))) return w;
      const lim = w.length >= 7 ? 2 : 1;
      let melhor = '', nota = Infinity;
      for (const x of lista) {
        if (Math.abs(x.length - w.length) > lim) continue;
        const d = distancia(w, x, lim);
        if (d > lim) continue;
        const n = d * 1000 - (x[0] === w[0] ? 100 : 0) - Math.min(vocab.get(x) || 0, 99);
        if (n < nota) { nota = n; melhor = x; }
      }
      if (melhor) { mudou = true; return melhor; }
      return w;
    });
    return mudou ? out.join(' ') : '';
  }
  // Palavras do dia a dia que querem dizer a mesma coisa no site (só usadas quando nada aparece).
  const SINONIMOS = {luz: ['iluminacao', 'luminaria', 'lampada'], luzes: ['iluminacao', 'luminaria'], lampada: ['luminaria', 'iluminacao'], lampadas: ['luminaria', 'iluminacao'],
    iluminacao: ['luminaria', 'lampada'], luminaria: ['iluminacao', 'lampada'], buraco: ['pavimentacao', 'calcamento'], asfalto: ['pavimentacao'], lixo: ['limpeza', 'coleta'],
    entulho: ['limpeza'], agua: ['abastecimento', 'pipa'], carro: ['veiculo'], carros: ['veiculos'], remedio: ['medicamento'], remedios: ['medicamentos'], escola: ['educacao', 'creche'],
    colegio: ['escola'], posto: ['saude', 'ubs'], medico: ['saude'], funcionario: ['servidor', 'efetivo'], funcionarios: ['servidores', 'efetivos'], estrada: ['estradas', 'via'], energia: ['luz', 'neoenergia'],
    conta: ['contas', 'fatura'], boleto: ['fatura', 'conta'], fatura: ['conta', 'contas'], cano: ['encanamento', 'agua'], vazamento: ['agua', 'encanamento']};
  const singular = w => w.length > 4 ? w.replace(/oes$/, 'ao').replace(/aes$/, 'ao').replace(/ais$/, 'al').replace(/eis$/, 'el').replace(/ns$/, 'm').replace(/(?<=[aeiou])s$/, '') : w;
  // Outras formas de dizer o mesmo, na ordem em que vale tentar: singular/plural, depois sinônimos.
  function outrasFormas(q) {
    const ws = norm(q).split(' ').filter(Boolean), out = [];
    const sing = ws.map(singular).join(' ');
    if (sing !== ws.join(' ')) out.push(sing);
    ws.forEach((w, i) => (SINONIMOS[w] || SINONIMOS[singular(w)] || []).forEach(s => out.push(ws.map((x, j) => (j === i ? s : x)).join(' '))));
    return [...new Set(out)].slice(0, 6);
  }
  const avisoTypo = (de, para) => `<p class="ajr-didyou">✨ Você quis dizer <b>${esc(para)}</b>? Mostro o que achei com a palavra mais próxima de “${esc(de.slice(0, 60))}”.</p>`;
  const avisoOutra = (de, para) => `<p class="ajr-didyou">✨ Não achei “${esc(de.slice(0, 60))}” escrito assim, então procurei por <b>${esc(para)}</b>.</p>`;
  // Todas as palavras digitadas (sem acento, maiúscula ou plural) estão no nome? "postes" → "POSTES E LUMINÁRIAS".
  const PALAVRA_VAZIA = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'as', 'os', 'em', 'no', 'na', 'nos', 'nas', 'pdf', 'relatorio']);
  const raiz = w => w.length > 3 ? w.replace(/(oes|aes|ais|eis|ns|s)$/, '') : w;
  function nomeTemBusca(q) {
    const ws = norm(q).split(' ').filter(w => w.length > 1 && !PALAVRA_VAZIA.has(w)).map(raiz);
    return nome => { if (!ws.length) return false; const n = norm(nome).split(' ').map(raiz); return ws.every(w => n.some(x => x.startsWith(w))); };
  }
  function tudoHtml(q, pl, partes, total, hits, aviso = '') {
    const {lugares, lanc, pessoas} = partes;
    // Regra da busca (Ricardo, 14/12/2026): quando o que foi digitado faz parte do nome de um grupo, área ou lugar,
    // esse lugar vem primeiro, em destaque, e os lançamentos vêm depois.
    const nomeBate = nomeTemBusca(q);
    const vistos = new Set();
    const L = [...pl, ...lugares].filter(p => { const k = norm(p.t) + '|' + (p.id || ''); if (vistos.has(k)) return false; vistos.add(k); return true; })
      .map((p, i) => ({p, i, b: nomeBate(p.t)})).sort((a, b) => (b.b - a.b) || (a.i - b.i)).map(x => x.p).slice(0, 6);
    const lugaresPrimeiro = L.some(p => nomeBate(p.t));
    const conta = [L.length && plural(L.length, 'lugar', 'lugares'), lanc.length && plural(lanc.length, 'lançamento', 'lançamentos'), pessoas.length && plural(pessoas.length, 'contato', 'contatos')].filter(Boolean);
    const resumo = conta.length > 1 ? conta.slice(0, -1).join(', ') + ' e ' + conta.at(-1) : conta[0];
    let body = aviso + `<p class="ajr-found-sum">Achei <b>${esc(resumo)}</b> com <mark>${esc(q.slice(0, 60))}</mark>. Toque em <b>Abrir</b> para ir direto:</p>`;
    const lugaresHtml = L.length ? `<h5 class="ajr-found-h">${lugaresPrimeiro ? '📁 Grupos e áreas com esse nome' : '📍 Lugares e áreas'}</h5>${placesHtml(L)}` : '';
    if (lugaresPrimeiro) body += lugaresHtml;
    if (lanc.length) body += `<h5 class="ajr-found-h">📝 Lançamentos</h5>${linhasHtml(lanc.slice(0, 6), q, 'lanc')}${lanc.length > 6 ? `<p class="ajr-small">E mais ${plural(lanc.length - 6, 'lançamento', 'lançamentos')}.</p>` : ''}`;
    if (!lugaresPrimeiro) body += lugaresHtml;
    if (pessoas.length) body += `<h5 class="ajr-found-h">👤 Pessoas e contatos</h5>${linhasHtml(pessoas.slice(0, 4), q, 'pes')}`;
    if (total > 6 || lanc.length > 6) body += `<div class="ajr-actions">${actBtn({l: `🔎 Ver todos os ${total} resultados organizados`, go: () => GO.busca(q)})}</div>`;
    if (hits.length) body += `<p class="ajr-small" style="margin-top:10px">Se a sua dúvida é como usar o site:</p>${chips(hits.slice(0, 3))}`;
    return res('🎯', 'ENCONTREI', `Achei “${esc(q.slice(0, 50))}”`, body, 'found');
  }
  function reply(q) {
    // o jeito de falar vira o comando certo (js/pepe-palavras.js); o que está sendo lançado ou respondido ao Pepe não muda
    if (W.pepePalavras?.interpretar && !W.pepeBot?.aguardando?.() && W.pepeBot?.intencao?.(q) !== 'lancar') q = W.pepePalavras.interpretar(q);
    const n = norm(q);
    // Mesmo Pepe do Telegram (js/pepe-bot.js): gráficos, plano anual, lançamento por texto, fotos e faturas, perguntas com números
    // e qualquer conversa que o Pepe do servidor começou (ele está esperando uma resposta) vão para ele.
    const pb = W.db && W.pepeBot;
    if (pb?.aguardando?.()) return pb.perguntar(q);
    const small = SMALL.find(x => x.re.test(n));
    if (small) return small.f();
    if (pb?.antes?.(q)) return pb.perguntar(q);
    const rel = W.ajudaRelatorio?.responder?.(q);
    if (rel) return rel;
    if (pb?.depois?.(q)) return pb.perguntar(q);
    const hits = answer(q);
    const pl = placeMatches(q, places(), true).slice(0, 4);
    const tk = tokens(q);
    const wantsCreate = (tk.has('#lancamento') || tk.has('#criar')) && !hits.slice(0, 1).some(e => ['excluir', 'concluir', 'editar', 'mover', 'buscar', 'pdf', 'conferir', 'contas', 'contasProcurar'].includes(e.id));
    const search = actBtn({l: `🔎 Ver tudo sobre “${q.slice(0, 40)}” na busca`, go: () => GO.busca(q)}, 'soft');
    const pergunta = PERGUNTA.test(n) || q.includes('?');
    const found = buscarTudo(q);
    // Erro de digitação ("postez"): a busca da tela já acha por aproximação; o Pepe diz a palavra certa e procura por ela.
    if (found.length && !pergunta && !wantsCreate) {
      const c = corrigirFrase(q);
      const f2 = c ? buscarTudo(c) : [];
      if (f2.length) {
        const pl2 = placeMatches(c, places(), true).slice(0, 4);
        return {html: tudoHtml(c, pl2, separar(f2, pl2), f2.length, [], avisoTypo(q, c)), after: completarComBanco(c, new Set(f2.map(e => String(e.data?.id))))};
      }
    }
    const partes = separar(found, pl);
    // "solicitação de luminária", "pedido de pipa": a pessoa quer registrar algo naquele lugar.
    const grp = pl.filter(p => p.kind === 'grp');
    if (wantsCreate && grp.length && canCreateItems()) {
      chat._create = chat._create || {};
      const opts = grp.slice(0, 3).map(p => { const id = 'g' + (++actSeq); chat._create[id] = p; return `<button type="button" class="ajr-place" data-create="${id}"><span class="ajr-place-ico" aria-hidden="true">📁</span><span class="ajr-place-txt"><b>${esc(p.t)}</b><small>${esc(p.sub)}</small></span><span class="ajr-place-go" aria-hidden="true">Lançar ➜</span></button>`; }).join('');
      const parecidos = partes.lanc.slice(0, 3);
      return res('📝', 'NOVO LANÇAMENTO', 'Vamos registrar isso', `<p>Escolha o grupo. Eu abro ele e mostro o botão <b>＋ Criar item</b>:</p><div class="ajr-places ajr-hits">${opts}</div>
        <ol><li>Toque em <b>＋ Criar item</b>.</li><li>Escreva quem pediu, o quê e onde.</li><li>Toque em <b>Salvar</b>.</li></ol>
        ${parecidos.length ? `<h5 class="ajr-found-h">🔁 Já existem lançamentos parecidos</h5>${linhasHtml(parecidos, q, 'lanc')}` : ''}
        <div class="ajr-actions">${search}</div>`, 'create');
    }
    // Pergunta de "como fazer" com resposta pronta: explica primeiro, e mostra o que achou nos registros embaixo.
    if (hits.length && (pergunta || !(partes.lanc.length || partes.pessoas.length || partes.lugares.length || pl.length))) {
      const html = entryHtml(hits[0]) + (hits.length > 1 ? `<p class="ajr-small" style="margin-top:10px">Também pode ser:</p>${chips(hits.slice(1, 4))}` : '') + (pl.length ? `<p class="ajr-small" style="margin-top:10px">Lugares com esse nome:</p>${placesHtml(pl)}` : '');
      // não é pergunta de "como fazer": explica, e embaixo mostra se a palavra também está em algum registro do site
      return pergunta ? html : {html, after: completarComBanco(q, new Set(), true)};
    }
    if (pl.length || found.length) return {html: tudoHtml(q, pl, partes, found.length, hits), after: completarComBanco(q, new Set(found.map(e => String(e.data?.id))))};
    const maybe = answer(q, 1).slice(0, 3);
    if (typeof W.db?.rpc === 'function') return naoAcheiAinda(q, maybe);
    return res('🔎', 'NÃO ENCONTREI', `Entendi: “${esc(q.slice(0, 60))}” 🌿`, `
      <p>Procurei <b>“${esc(q.slice(0, 60))}”</b> em tudo o que você pode ver (áreas, grupos, lançamentos e contatos) e não apareceu nada.</p>
      <p class="ajr-small">Tente só uma parte do nome, outra palavra ou confira a digitação.</p>
      <div class="ajr-actions">${actBtn({l: '🔎 Procurar com outras palavras', go: () => GO.busca()})}</div>
      ${maybe.length ? `<p class="ajr-small" style="margin-top:10px">Talvez você queira:</p>${chips(maybe)}` : ''}
      <p class="ajr-small" style="margin-top:10px">Ou escolha o que quer fazer:</p>${gestos()}`, 'info');
  }

  // ── voz (grátis, do próprio navegador) ───────────────────────
  function speech() { return W.SpeechRecognition || W.webkitSpeechRecognition; }
  let rec = null;
  function listen(btn) {
    const R = speech();
    if (!R) return;
    if (rec) { try { rec.stop(); } catch (_) {} return; }
    rec = new R();
    rec.lang = 'pt-BR'; rec.interimResults = true; rec.maxAlternatives = 1;
    btn.classList.add('on'); btn.textContent = '⏺'; input.placeholder = 'Pode falar… estou ouvindo';
    let final = '';
    rec.onresult = ev => { let t = ''; for (const r of ev.results) t += r[0].transcript; input.value = t; if (ev.results[ev.results.length - 1].isFinal) final = t; };
    const end = () => { btn.classList.remove('on'); btn.textContent = '🎤'; input.placeholder = 'Escreva sua dúvida. Ex.: como gerar o PDF'; rec = null; if (final.trim()) ask(final); };
    rec.onend = end;
    rec.onerror = () => { final = ''; };
    try { rec.start(); } catch (_) { end(); }
  }

  // ── ações ────────────────────────────────────────────────────
  function runAction(id) {
    const a = actsStore.get(id);
    if (!a) return;
    if (a.tab) return setTab(a.tab);
    if (a.tour) return tour();
    if (a.go) { close(); setTimeout(() => a.go(), 40); return; }
    if (a.show) return showWhere(a);
  }

  function resolveSel(sel) { const s = typeof sel === 'function' ? sel() : sel; return typeof s === 'string' ? firstVisible(s) : s; }

  function showWhere(a) {
    const here = resolveSel(a.show);
    if (here) { close(); return spotlight(here, a.tt, a.d); }
    if (a.before) { close(); a.before(); return waitFor(a.show, el => spotlight(el, a.tt, a.d), () => notFound()); }
    if (a.grupo) {
      if (isGroupScreen()) { botMsg(`<h4>Nesta tela não tem esse botão</h4><p>Ele aparece nos lançamentos do grupo. Se o grupo estiver vazio ou você não puder editar aqui, escolha outro grupo:</p>${groupPicker(a)}`); return; }
      const gs = workGroups(a.grupo === 'ver' ? 'acesso' : a.grupo);
      if (!gs.length) { botMsg('<p>Você ainda não tem um grupo liberado para isso. Fale com quem administra o sistema.</p>'); return; }
      if (gs.length === 1) { close(); call('openActivity', gs[0].id); return waitFor(a.show, el => spotlight(el, a.tt, a.d), () => notFound()); }
      botMsg(`<h4>Em qual grupo?</h4><p>Escolha o grupo e eu mostro o botão <b>${esc(a.tt)}</b> lá dentro.</p>${groupPicker(a)}`);
      return;
    }
    notFound();
  }
  let pickSeq = 0; const pickers = new Map();
  function groupPicker(a) {
    const id = 'p' + (++pickSeq);
    const gs = workGroups(a.grupo === 'ver' ? 'acesso' : a.grupo).sort((x, y) => String(x.name || '').localeCompare(String(y.name || ''), 'pt-BR'));
    pickers.set(id, {a, gs});
    setTimeout(() => {
      const box = chat.querySelector(`[data-picker="${id}"]`);
      const f = box?.querySelector('.ajr-filter');
      const paint = () => {
        const q = norm(f.value);
        const list = gs.filter(g => !q || norm(g.name + ' ' + homeSec(g)).includes(q)).slice(0, 8);
        box.querySelector('.ajr-places').innerHTML = list.length ? list.map(g => `<button type="button" class="ajr-place" data-pick="${id}:${esc(g.id)}"><span class="ajr-place-ico" aria-hidden="true">📁</span><span class="ajr-place-txt"><b>${esc(g.name)}</b><small>${esc(homeSec(g) || 'Grupo')}</small></span><span class="ajr-place-go" aria-hidden="true">Abrir ➜</span></button>`).join('') : '<p class="ajr-side-note">Nenhum grupo com esse nome.</p>';
      };
      f?.addEventListener('input', paint);
      if (f) paint();
    });
    return `<div data-picker="${id}" style="display:grid;gap:8px;margin-top:8px">${gs.length > 8 ? `<input class="ajr-filter" type="search" aria-label="Procurar grupo" placeholder="Procure o grupo (${gs.length} no total)">` : '<input class="ajr-filter" type="hidden">'}<div class="ajr-places"></div></div>`;
  }
  function pickGroup(v) {
    const [pid, gid] = String(v).split(/:(.+)/);
    const pk = pickers.get(pid);
    if (!pk) return;
    close();
    call('openActivity', gid);
    waitFor(pk.a.show, el => spotlight(el, pk.a.tt, pk.a.d), () => notFound(true));
  }
  function createIn(id) {
    const p = chat._create?.[id];
    if (!p) return;
    close();
    p.go();
    waitFor('.activity-create-primary', el => spotlight(el, '＋ Criar item', 'Toque aqui para registrar o novo pedido neste grupo.'), () => notFound(true));
  }
  function waitFor(sel, ok, fail, ms = 3500) {
    const t0 = Date.now();
    (function tick() {
      const el = resolveSel(sel);
      if (el) return ok(el);
      if (Date.now() - t0 > ms) return fail?.();
      setTimeout(tick, 120);
    })();
  }
  function notFound(inGroup) {
    tipOnly('Não achei esse botão aqui', inGroup ? 'Este grupo ainda não tem lançamento com esse botão, ou seu usuário não pode usá-lo aqui. Abra outro grupo e tente de novo.' : 'Ele não aparece nesta tela para o seu usuário. Abra o Pepe e veja os passos.');
  }

  // ── destaque na tela ─────────────────────────────────────────
  let spotEls = [];
  function clearSpot() { spotEls.forEach(el => el.remove()); spotEls = []; W.removeEventListener('resize', placeSpot); W.removeEventListener('scroll', placeSpot, true); D.removeEventListener('keydown', spotKey, true); }
  function spotKey(ev) { if (ev.key === 'Escape') { ev.preventDefault(); clearSpot(); } }
  let spotTarget = null;
  function placeSpot() {
    const [ring, tip] = spotEls;
    if (!ring || !spotTarget?.isConnected) return;
    const r = spotTarget.getBoundingClientRect(), pad = 6;
    Object.assign(ring.style, {left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px'});
    const vw = W.innerWidth, vh = W.innerHeight, tw = Math.min(330, vw - 24), th = tip.offsetHeight || 150;
    let top = r.bottom + 14;
    if (top + th > vh - 12) top = Math.max(12, r.top - th - 14);
    if (top + th > vh - 12) top = Math.max(12, vh - th - 12);
    let left = Math.min(Math.max(12, r.left + r.width / 2 - tw / 2), vw - tw - 12);
    Object.assign(tip.style, {left: left + 'px', top: top + 'px'});
  }
  function spotlight(el, title, text, steps) {
    clearSpot();
    spotTarget = el;
    el.scrollIntoView({block: 'center', inline: 'nearest', behavior: 'auto'});
    const catcher = D.createElement('div'); catcher.className = 'ajr-spot-catch';
    const ring = D.createElement('div'); ring.className = 'ajr-spot';
    const tip = D.createElement('div'); tip.className = 'ajr-spot-tip'; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-live', 'polite');
    const nav = steps ? `${steps.i > 0 ? '<button type="button" class="ajr-btn soft" data-spot="prev">← Anterior</button>' : ''}${steps.i < steps.n - 1 ? `<button type="button" class="ajr-btn" data-spot="next">Próximo (${steps.i + 2} de ${steps.n}) ➜</button>` : '<button type="button" class="ajr-btn teal" data-spot="ok">✓ Terminar o tour</button>'}<button type="button" class="ajr-btn soft" data-spot="ok">Sair</button>`
      : '<button type="button" class="ajr-btn teal" data-spot="ok">✓ Entendi</button><button type="button" class="ajr-btn soft" data-spot="back">🤖 Voltar ao Pepe</button>';
    tip.innerHTML = `<b>${esc(title || 'Aqui')}</b><span>${esc(text || '')}</span><div class="ajr-actions">${nav}</div>`;
    catcher.addEventListener('click', () => clearSpot());
    tip.addEventListener('click', ev => {
      const b = ev.target.closest('[data-spot]'); if (!b) return;
      const k = b.dataset.spot;
      if (k === 'ok') clearSpot();
      else if (k === 'back') { clearSpot(); open(); }
      else if (k === 'next') steps.go(steps.i + 1);
      else if (k === 'prev') steps.go(steps.i - 1);
    });
    D.body.append(catcher, ring, tip);
    spotEls = [ring, tip, catcher];
    placeSpot();
    requestAnimationFrame(placeSpot);
    W.addEventListener('resize', placeSpot);
    W.addEventListener('scroll', placeSpot, true);
    D.addEventListener('keydown', spotKey, true);
    tip.querySelector('[data-spot]')?.focus({preventScroll: true});
  }
  function tipOnly(title, text) {
    clearSpot();
    const tip = D.createElement('div'); tip.className = 'ajr-spot-tip'; tip.setAttribute('role', 'alert');
    tip.innerHTML = `<b>${esc(title)}</b><span>${esc(text)}</span><div class="ajr-actions"><button type="button" class="ajr-btn" data-spot="back">🤖 Falar com o Pepe</button><button type="button" class="ajr-btn soft" data-spot="ok">Fechar</button></div>`;
    Object.assign(tip.style, {left: '50%', top: '30%', transform: 'translateX(-50%)'});
    tip.addEventListener('click', ev => { const b = ev.target.closest('[data-spot]'); if (!b) return; clearSpot(); if (b.dataset.spot === 'back') open(); });
    D.body.appendChild(tip);
    spotEls = [tip];
    D.addEventListener('keydown', spotKey, true);
  }

  // ── dicas e tour da tela atual ───────────────────────────────
  const TIPS = [
    {sel: () => firstVisible('#content > .nav-trail'), t: '← Voltar e caminho', d: 'Volta um nível. O caminho mostra onde você está; toque numa parte para ir até ela.'},
    {sel: '.activity-create-primary', t: '＋ Criar item', d: 'Cria um lançamento novo neste grupo.'},
    {sel: '.bulk-entry-button', t: '▦ Lançar em lote', d: 'Planilha para lançar muitos de uma vez (cola até do Excel).'},
    {sel: byText('.group-cmdbar .gcb-tool', /Buscar/), t: '🔍 Buscar no grupo', d: 'Procura só dentro deste grupo.'},
    {sel: byText('.group-cmdbar .gcb-tool', /PDF/), t: '📄 PDF', d: 'Gera o relatório do grupo, com o que foi feito e o que falta.'},
    {sel: '.group-cmdbar .gcb-actions > summary', t: '⚙️ Mais', d: 'Editar grupo, link de conferência, concluir o grupo e outras opções.'},
    {sel: '.gcb-view > summary', t: '👁 Exibição', d: 'Escolha ver em lista, cards ou tabela.'},
    {sel: byClick(/toggleDone\([^)]*,\s*1\s*\)/), t: '✓ Concluir', d: 'Marca o lançamento como atendido.'},
    {sel: '.attendance-move-button', t: 'Mover', d: 'Leva o lançamento para o grupo certo.'},
    {sel: '.uv-gesto.is-main', t: '＋ Novo lançamento', d: 'Escolha o espaço e faça o lançamento desta secretaria.'},
    {sel: '.ccf-new-top', t: '＋ Lançar conta', d: 'Registra uma conta nova (ou várias de uma vez).'},
    {sel: byText('.cc-workspace-tab', /Procurar/), t: '🔎 Procurar contas', d: 'Acha qualquer conta pelo que você lembrar.'},
    {sel: '.secretary-workspace-grid', t: 'Áreas desta secretaria', d: 'Toque numa porta para entrar na área.'},
    {sel: '.field-capture-banner:not(.disabled)', t: '📷 Registro de campo', d: 'Foto com data e localização, direto para o grupo certo.'},
    {sel: searchSel, t: '⌕ Buscar no sistema', d: 'Ache qualquer pessoa, pedido ou grupo.'},
    {sel: menuSel, t: mobile() ? '☰ Menu' : 'Menu das secretarias', d: 'Todas as secretarias e áreas que você pode abrir.'},
    {sel: '#offline-chip', t: 'Conexão', d: 'Mostra se está online. Sem internet, os lançamentos ficam guardados e são enviados depois.'}
  ];
  function currentTips() {
    const seen = new Set();
    return TIPS.map(tp => ({...tp, el: resolveSel(typeof tp.sel === 'function' ? tp.sel : tp.sel)}))
      .filter(tp => tp.el && !seen.has(tp.el) && seen.add(tp.el));
  }
  function dicas() {
    const list = currentTips();
    const k = 'd' + (++actSeq);
    actsStore.set(k + 'all', {tour: true});
    botMsg(`<h4>💡 Nesta tela (${esc(hereText())})</h4>
      <p>Toque num item e eu mostro onde ele fica:</p>
      <div class="ajr-actions">${list.slice(0, 9).map(tp => actBtn({l: '👉 ' + tp.t, show: () => (tp.el.isConnected ? tp.el : resolveSel(tp.sel)), tt: tp.t, d: tp.d}, 'soft')).join('')}</div>
      <div class="ajr-actions"><button type="button" class="ajr-btn" data-act="${k}all">▶ Tour guiado desta tela</button></div>`);
  }
  function tour() {
    const list = currentTips().slice(0, 8);
    if (!list.length) { botMsg('<p>Esta tela não tem botões para mostrar agora.</p>'); return; }
    close();
    const go = i => { const tp = list[i]; const el = tp.el.isConnected ? tp.el : resolveSel(tp.sel); if (!el) return clearSpot(); spotlight(el, tp.t, tp.d, {i, n: list.length, go}); };
    go(0);
  }

  // ── abrir / fechar ───────────────────────────────────────────
  // Acolhimento (docs/NEURO-UX.md): saudação pelo horário, com o nome, e a data no alto.
  function saudacao() {
    const h = new Date().getHours();
    const s = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const n = firstName();
    return n ? `${s}, ${n} 👋` : `${s} 👋`;
  }

  function open(q) {
    buildPanel();
    clearSpot();
    lastFocus = D.activeElement;
    if (!chat.children.length) greet();
    else { const h = chat.querySelector('.ajr-here-line b'); if (h) h.textContent = hereText(); }
    renderSide('');
    setTab('chat');
    ov.hidden = false;
    D.body.classList.add('ajr-open');
    acompanhar(600);
    fimDaConversa();
    refresh();
    if (q) ask(q);
    if (!touch()) setTimeout(() => input.focus({preventScroll: true}), 60);
    else setTimeout(() => ov.querySelector('.ajr-close')?.focus({preventScroll: true}), 60);
  }
  function close() {
    if (!ov || ov.hidden) return;
    ov.hidden = true;
    D.body.classList.remove('ajr-open');
    ov.style.removeProperty('height'); ov.style.removeProperty('top');
    if (rec) { try { rec.stop(); } catch (_) {} }
    refresh();
    if (lastFocus?.isConnected && lastFocus !== D.body) lastFocus.focus?.({preventScroll: true});
  }

  // O robô só aparece com alguém logado e some quando outra janela está aberta por cima.
  function blocked() {
    const b = D.body;
    if (!S().user) return true;
    if (b.classList.contains('ajr-open') || b.classList.contains('sidebar-open') || b.classList.contains('global-search-open')) return true;
    if (spotEls.length) return true;
    const m = D.getElementById('modal-ov');
    if (m && m.style.display && m.style.display !== 'none') return true;
    const bo = D.getElementById('busca-overlay');
    if (bo && bo.style.display && bo.style.display !== 'none') return true;
    return [...D.querySelectorAll('[aria-modal="true"]')].some(el => !el.closest('.ajr-ov') && visible(el));
  }
  function refresh() {
    if (!fab) return;
    const logged = !!S().user;
    fab.hidden = !logged;
    D.body.classList.toggle('ajr-on', logged);
    fab.classList.toggle('ajr-off', logged && blocked());
  }

  function start() {
    if (!D.body) return;
    buildFab();
    refresh();
    setInterval(refresh, 500);
    // Ctrl + / (ou F1) abre o assistente no computador.
    D.addEventListener('keydown', ev => {
      if ((ev.key === 'F1' || ((ev.ctrlKey || ev.metaKey) && ev.key === '/')) && S().user) { ev.preventDefault(); open(); }
    });
  }

  // Grupos e secretarias que o login abre (relatórios do chat só usam estes).
  function acesso() {
    const nomeSec = id => (S().secretarias || []).find(x => String(x.id) === String(id))?.name || '';
    const grupos = workGroups().map(g => {
      let s = null; try { s = W.groupHomeSecretary?.(g) || null; } catch (_) {}
      const secId = s?.id || g.demanda_secretaria_id || '';
      return {id: g.id, name: String(g.name || ''), secId, secName: s?.name || nomeSec(secId)};
    });
    const secs = new Map();
    grupos.forEach(g => { if (g.secId && g.secName) secs.set(String(g.secId), {id: g.secId, name: g.secName}); });
    const h = decodeURIComponent(location.hash || '');
    const ga = h.match(/^#activity\/(.+)$/), sa = h.match(/^#secretaria\/(.+)$/);
    const atual = ga ? grupos.find(g => String(g.id) === ga[1])?.id ?? null : null;
    const atualSec = sa ? secs.get(sa[1])?.id ?? null : (atual ? grupos.find(g => g.id === atual)?.secId || null : null);
    return {grupos, secretarias: [...secs.values()], atual, atualSec, contas: !!contasGroup() || canMod('contas')};
  }

  W.ajudaRobo = {open, close, ask: q => open(q), answer: q => answer(q).map(e => e.id), places: () => places().map(p => p.t), tips: () => currentTips().map(t => t.t), spotlight, clearSpot, _acesso: acesso};
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
