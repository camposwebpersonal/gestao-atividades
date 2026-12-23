// Banco de palavras do Pepe (Ricardo, 17/12/2026): do jeito que a pessoa fala para o comando certo, em QUALQUER pedido.
//  1) interpretar(): roda antes de tudo, no site e no Telegram. Tira a saudação e os rodeios ("Bom dia Pepe, tem como você me
//     mandar…"), corrige a digitação das palavras de comando e troca o jeito de falar ("o que falta pagar" → "a pagar").
//  2) coisas/meio/frases/apelidos: ativam o "tudo sobre um lugar" (js/fichas-locais.js).
// Quer que o Pepe entenda um jeito novo de falar? Acrescente aqui: vale na hora para o Pepe do site e o do Telegram.
// Sem acento e em minúsculas; a comparação já ignora acento, maiúscula, plural simples e pequenos erros de digitação.
(function () {
  const B = {
    // "todas as INFORMAÇÕES do cedoca", "FICHA do canil", "DETALHES do matadouro"
    coisas: ['informacao', 'informacoes', 'informacoe', 'infos', 'info', 'dado', 'dados', 'ficha', 'fichas', 'cadastro', 'cadastros', 'detalhe', 'detalhes', 'tudo', 'dossie', 'perfil', 'raio x', 'numero', 'numeros', 'registro', 'registros',
      'relogio', 'relogios', 'hidrometro', 'hidrometros', 'medidor', 'medidores', 'contador', 'contadores', 'conta contrato', 'contas contrato', 'matricula', 'matriculas'],
    // podem vir entre a coisa e o lugar: "informações COMPLETAS CADASTRADAS NO SITE do cedoca"
    meio: ['da celpe', 'da compesa', 'da aqua', 'celpe', 'compesa', 'aqua', 'da celpe e da compesa', 'da celpe e compesa', 'de luz', 'de agua', 'de luz e agua', 'de agua e luz', 'completo', 'completa', 'completos', 'completas', 'cadastrado', 'cadastrada', 'cadastrados', 'cadastradas', 'cadastrais', 'registrado', 'registrada', 'registradas', 'registrados', 'geral', 'gerais', 'disponiveis', 'existentes',
      'que tem', 'que tiver', 'que ha', 'que existe', 'que existem', 'que voce tem', 'que voce sabe', 'que vc tem', 'que vc sabe', 'que sabe', 'que esta', 'que estao', 'no cadastro', 'no sistema', 'no site', 'ai', 'ai no site', 'ai no sistema'],
    // dispensam a "coisa": "O QUE VOCÊ SABE SOBRE o canil", "ME FALA DO matadouro"
    frases: ['o que voce sabe', 'o que vc sabe', 'o que tu sabe', 'o que sabe', 'o que voce tem', 'o que vc tem', 'o que tem', 'me fale', 'me fala', 'fale', 'fala', 'me conte', 'me conta', 'conte', 'me explica', 'me explique', 'quero saber', 'queria saber', 'preciso saber', 'gostaria de saber'],
    // apelidos e nomes do dia a dia → como está no cadastro
    apelidos: {abatedouro: 'matadouro', curral: 'canil', zoonoses: 'canil', zoonose: 'canil', postinho: 'usf', posto: 'usf', ubs: 'usf', psf: 'usf', esf: 'usf', colegio: 'escola', grupo: 'escola', feira: 'mercado', ceasa: 'mercado',
      exposicoes: 'exposicao', expocose: 'exposicao', vaquejada: 'exposicao', laticinio: 'cedoca', usina: 'cedoca', queijaria: 'cedoca', samu: 'samu', hmagl: 'hospital', correio: 'correios', biblio: 'biblioteca', conselho: 'conselho'},

    // ── intérprete ──
    saudacoes: ['bom dia', 'boa tarde', 'boa noite', 'oi', 'oii', 'oie', 'ola', 'opa', 'e ai', 'eai', 'salve', 'fala pepe', 'oi pepe', 'tudo bem', 'tudo bom', 'como vai', 'pepe'],
    // somem de qualquer ponto da frase
    rodeios: ['por favor', 'por gentileza', 'por obsequio', 'faz favor', 'faca o favor', 'pfv', 'pfvr', 'se puder', 'se possivel', 'se der', 'quando puder', 'para mim', 'pra mim', 'pra eu ver', 'para eu ver', 'pra gente', 'para a gente', 'meu amigo', 'meu querido', 'meu caro', 'pepe', 'ai', 'a gente ta', 'a gente esta', 'nos estamos', 'a gente'],
    // começo do pedido que só quer dizer "quero"
    comecos: ['tem como', 'teria como', 'tem condicoes de', 'sera que', 'sera que da pra', 'sera que da para', 'da pra', 'da para', 'daria pra', 'daria para', 'voce pode', 'voce poderia', 'vc pode', 'vc poderia', 'pode', 'poderia', 'voce consegue', 'vc consegue', 'consegue',
      'eu quero que voce', 'eu queria que voce', 'quero que voce', 'queria que voce', 'eu preciso que voce', 'preciso que voce', 'eu gostaria que voce', 'gostaria que voce', 'eu quero', 'eu queria', 'eu preciso', 'eu preciso de', 'to precisando', 'to precisando de', 'estou precisando de', 'eu gostaria de'],
    verbos: ['mandar', 'mande', 'manda', 'mandasse', 'enviar', 'envie', 'envia', 'enviasse', 'passar', 'passe', 'passa', 'passasse', 'dissesse', 'dar', 'de', 'da', 'desse', 'mostrar', 'mostre', 'mostra', 'mostrasse', 'gerar', 'gere', 'gera', 'gerasse', 'fazer', 'faca', 'faz', 'fizesse', 'trazer', 'traga', 'traz', 'trouxesse', 'tirar', 'tire', 'tira', 'tirasse', 'emitir', 'emita', 'emite',
      'puxar', 'puxe', 'puxa', 'preparar', 'prepare', 'prepara', 'montar', 'monte', 'monta', 'arrumar', 'arrume', 'arruma', 'arranjar', 'arranje', 'arranja', 'ver', 'ver ai', 'baixar', 'baixe', 'baixa', 'separar', 'separe', 'separa', 'solta', 'solte'],
    // [como a pessoa fala] → o comando que o Pepe já conhece
    trocas: [
      ['em pdf', ['em arquivo', 'no arquivo', 'em documento', 'num documento', 'arquivo pdf', 'em formato pdf', 'no formato pdf', 'formato pdf', 'num pdf', 'pra imprimir', 'para imprimir', 'pra eu imprimir', 'para eu imprimir', 'pra impressao', 'para impressao', 'em pdefe', 'pdefe', 'em pfd', 'pfd', 'em dpf']],
      ['em texto', ['por escrito', 'so escrito', 'so o texto', 'em mensagem', 'escrito aqui']],
      ['relatorio', ['apanhado', 'apanhado geral', 'demonstrativo', 'demostrativo', 'balancete', 'prestacao de contas', 'relato', 'extrato', 'um geral', 'posicao']],
      ['a pagar', ['sem pagar', 'que falta pagar', 'que faltam pagar', 'falta pagar', 'faltam pagar', 'faltando pagar', 'que estao faltando pagar', 'devendo', 'que estamos devendo', 'estamos devendo', 'que a gente ta devendo', 'que a gente deve', 'que devemos', 'em debito', 'que nao foram pagas', 'que nao foi paga', 'nao foram pagas', 'que ainda nao pagou', 'que ainda nao pagamos', 'que nao pagamos', 'por pagar', 'que tem pra pagar', 'que tem para pagar', 'que tem que pagar', 'pra pagar', 'para pagar', 'que precisa pagar']],
      ['pagas', ['que ja foram pagas', 'ja foram pagas', 'que foram pagas', 'que ja pagou', 'que ja pagamos', 'que pagamos', 'ja pagas', 'que a gente ja pagou']],
      ['atrasados', ['que passaram do prazo', 'passaram do prazo', 'que passou do prazo', 'que estouraram o prazo', 'com prazo vencido', 'com o prazo vencido', 'que estao em atraso', 'em atraso', 'que estao atrasados', 'que estao atrasadas']],
      ['pendentes', ['que falta fazer', 'que faltam fazer', 'que falta resolver', 'que faltam resolver', 'por fazer', 'por resolver', 'sem resolver', 'sem solucao', 'que nao foram resolvidos', 'que nao foram resolvidas', 'que nao foram feitos', 'que nao foram feitas', 'nao resolvidos', 'nao resolvidas', 'nao atendidos', 'nao atendidas', 'que nao foram atendidos', 'que nao foram atendidas', 'nao concluidos', 'nao concluidas', 'que ainda nao foram feitos', 'que ainda nao foram feitas', 'que ainda faltam', 'que esta na fila', 'que estao na fila', 'na fila', 'em espera']],
      ['concluidos', ['que ja foram feitos', 'que ja foram feitas', 'que foram feitos', 'que foram feitas', 'ja feitos', 'ja feitas', 'que ja foram resolvidos', 'que ja foram resolvidas', 'que foram resolvidos', 'que foram resolvidas', 'ja resolvidos', 'ja resolvidas', 'que ja foram atendidos', 'que ja foram atendidas', 'ja atendidos', 'ja atendidas']],
      ['contas de luz', ['contas da celpe', 'conta da celpe', 'contas celpe', 'conta celpe', 'contas da neoenergia', 'conta da neoenergia', 'faturas da celpe', 'fatura da celpe', 'talao de luz', 'taloes de luz', 'talao da celpe', 'taloes da celpe', 'papel da luz']],
      ['contas de agua', ['contas da compesa', 'conta da compesa', 'contas compesa', 'conta compesa', 'faturas da compesa', 'fatura da compesa', 'talao de agua', 'taloes de agua', 'talao da compesa', 'taloes da compesa', 'papel da agua', 'contas da aqua', 'conta da aqua', 'contas aqua', 'conta aqua', 'faturas da aqua', 'fatura da aqua']],
      ['quanto deu a conta de', ['quanto a gente gastou com', 'quanto a gente gasta com', 'quanto a prefeitura gastou com', 'quanto a prefeitura gasta com', 'quanto gastou com', 'quanto gastamos com', 'quanto foi gasto com', 'quanto foi de', 'quanto veio de', 'quanto a gente pagou de']],
      ['contas de', ['a gente gastou com', 'a prefeitura gastou com', 'a gente gasta com', 'gastou com', 'gastamos com', 'foi gasto com', 'foi gasto de', 'gastamos de', 'gastou de', 'gastos com', 'gasto com', 'gastos de', 'despesas com', 'despesa com']],
      ['seguros', ['seguro dos carros', 'seguro dos veiculos', 'seguro da frota', 'seguros dos carros', 'seguros dos veiculos', 'seguros da frota', 'seguro das ambulancias']],
      ['extintores', ['extintores de incendio', 'extintor de incendio']],
      ['mes passado', ['mes que passou', 'ultimo mes que passou']], ['semana passada', ['semana que passou']], ['este mes', ['mes corrente', 'mes em curso', 'mes atual']]
    ],
    // palavras de comando que o Pepe corrige quando vêm com erro de digitação
    corrige: ['relatorio', 'relatorios', 'pendente', 'pendentes', 'atrasados', 'atrasadas', 'concluidos', 'concluidas', 'vencidas', 'vencidos', 'extintores', 'licitacao', 'licitacoes', 'contratos', 'quinzena', 'vencimentos', 'janeiro', 'fevereiro', 'setembro', 'outubro', 'novembro', 'dezembro'],
    // palavras de verdade parecidas com as de cima: não mexer
    certas: ['solicitacao', 'solicitacoes', 'vendidas', 'vendidos', 'contratar', 'contato', 'contatos', 'contrato', 'licitante', 'parentes', 'pendencia', 'pendencias', 'vencimento', 'atrasado', 'atrasada', 'concluido', 'concluida', 'vencido', 'vencida', 'extintor', 'janeiros']
  };

  // ── o intérprete ──
  const dobra = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const mapa = l => { const m = new Map(); let max = 1; for (const [k, v] of l) { m.set(k, v); max = Math.max(max, k.split(' ').length); } return {m, max}; };
  const SAUD = mapa(B.saudacoes.map(k => [k, ''])), ROD = mapa(B.rodeios.map(k => [k, ''])), COM = mapa(B.comecos.map(k => [k, 'quero'])), VER = mapa(B.verbos.map(k => [k, 'quero']));
  const TRO = mapa(B.trocas.flatMap(([para, de]) => de.map(k => [k, para])));
  const CORR = new Set(B.corrige), CERTAS = new Set(B.certas);
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return 9;
    let p = [...Array(b.length + 1).keys()], pp = null;
    for (let i = 1; i <= a.length; i++) {
      const q = [i];
      for (let j = 1; j <= b.length; j++) {
        q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) q[j] = Math.min(q[j], pp[j - 2] + 1); // letras trocadas
      }
      pp = p; p = q;
    }
    return p[b.length];
  }
  /** A maior expressão do banco que começa na palavra i. */
  function acha(ws, i, D) { for (let k = Math.min(D.max, ws.length - i); k > 0; k--) { const c = ws.slice(i, i + k).map(w => w.n).join(' '); if (D.m.has(c)) return {k, v: D.m.get(c)}; } return null; }
  /** "Bom dia Pepe, tem como você me mandar o relatoro das contas de luz que falta pagar pra imprimir?" → "relatorio das contas de luz a pagar em pdf?"
   *  O resto da frase (nomes, datas, acentos) fica como a pessoa escreveu. Sobrando só a saudação, devolve a frase original. */
  function interpretar(texto) {
    const bruto = String(texto ?? '').trim();
    if (!bruto || bruto.length > 300 || bruto.startsWith('/') || bruto.includes('\n')) return bruto;
    let ws = bruto.split(/\s+/).map(t => ({t, n: dobra(t)}));
    // traços e barras soltos ("PIPA - AGRICULTURA") ficam presos à palavra de antes
    ws = ws.reduce((l, w) => { if (w.n || !l.length) l.push(w); else l[l.length - 1].t += ' ' + w.t; return l; }, []);
    const antes = ws.map(w => w.n).join(' ');
    const tira = D => { let mudou = false; for (let a; ws.length && (a = acha(ws, 0, D));) { ws = ws.slice(a.k); mudou = true; } return mudou; };
    const interrog = /\?\s*$/.test(bruto);
    tira(SAUD);
    if (!ws.length) return bruto;
    // no meio da frase
    const out = [];
    for (let i = 0; i < ws.length;) {
      const r = acha(ws, i, ROD); if (r) { i += r.k; continue; }
      const t = acha(ws, i, TRO); if (t) { t.v.split(' ').forEach(p => out.push({t: p, n: p})); i += t.k; continue; }
      const w = ws[i++];
      if (w.n.length >= 6 && /^[a-z]+$/.test(w.n) && !CORR.has(w.n) && !CERTAS.has(w.n)) {
        const max = w.n.length >= 9 ? 2 : 1, perto = B.corrige.filter(c => c[0] === w.n[0]).map(c => [dist(w.n, c, max), c]).filter(x => x[0] <= max).sort((a, b) => a[0] - b[0])[0];
        if (perto) { out.push({t: perto[1], n: perto[1]}); continue; }
      }
      out.push(w);
    }
    ws = out;
    // rodeio do começo: "tem como (você) (me) mandar (um)…" — só some quando vem um pedido de entrega depois
    for (let volta = 0; volta < 3 && ws.length; volta++) {
      const c = acha(ws, 0, COM); let i = c ? c.k : 0;
      if (ws[i] && /^(voce|vc|tu)$/.test(ws[i].n)) i++;
      const me = ws[i]?.n === 'me'; if (me) i++;
      const v = acha(ws, i, VER);
      if (v && (c || me || !/^(de|da)$/.test(ws[i].n)) && ws.length > i + v.k) { ws = ws.slice(i + v.k); if (/^(um|uma|o|a|os|as)$/.test(ws[0].n) && ws.length > 1) ws = ws.slice(1); continue; }
      if (c && /^(eu |to |estou )/.test(ws.slice(0, c.k).map(w => w.n).join(' ') + ' ') && ws.length > c.k) { ws = ws.slice(c.k); continue; }
      break;
    }
    if (!ws.length || ws.every(w => w.n.length < 3 || /^(um|uma|quero)$/.test(w.n))) return bruto;
    if (ws.map(w => w.n).join(' ') === antes) return bruto; // nada a traduzir: a frase fica exatamente como veio
    const fim = ws.map(w => w.t).join(' ').replace(/^[,.;:!-]+\s*/, '');
    return interrog && !/\?$/.test(fim) ? fim + '?' : fim;
  }
  B.interpretar = interpretar;
  if (typeof window !== 'undefined') window.pepePalavras = B;
  globalThis.__pepePalavras = B;
})();
