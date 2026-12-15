// Vigências: seguros dos veículos, contratos das licitações e prazos das multas.
// Seguros: a vigência das apólices (pedido do Ricardo, 15/12/2026: "PDF de todos os seguros vencidos").
// Os seguros ficam no Controle de Contas: grupo SEGUROS → cada lançamento é uma apólice (FROTA EDUCAÇÃO - MAPFRE…)
// e cada subitem é um veículo com o campo "Vigência" ("29/07/2025 a 29/07/2026").
// Um código só para tudo: o painel do Pepe no site, o PDF do site e o PDF do Pepe no Telegram
// (o bot leva este arquivo junto, ver tools/bot-pdf-site.mjs). Por isso aqui não há nada de tela.
(function () {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const ef = r => { let e = r?.extra_fields; if (typeof e === 'string') { try { e = JSON.parse(e); } catch (_) { e = {}; } } return e && typeof e === 'object' ? e : {}; };
  const campo = (r, frag) => { const k = norm(frag); for (const [n, v] of Object.entries(ef(r))) if (norm(n).includes(k) && v !== null && typeof v !== 'object' && String(v).trim()) return String(v).trim(); return ''; };
  const RE_VIG = /(\d{2})\/(\d{2})\/(\d{4})\s*(?:a|até|ate|-|–)\s*(\d{2})\/(\d{2})\/(\d{4})/i;
  const pad = n => String(n).padStart(2, '0');
  const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const br = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
  const diff = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  const plural = (n, um, v) => `${n} ${n === 1 ? um : v}`;

  /** A vigência de um registro (veículo/local), ou null quando não tem. */
  function vigencia(r) {
    const t = campo(r, 'vigencia'), m = t.match(RE_VIG);
    if (m) return {inicio: `${m[3]}-${m[2]}-${m[1]}`, fim: `${m[6]}-${m[5]}-${m[4]}`, texto: `${m[1]}/${m[2]}/${m[3]} a ${m[4]}/${m[5]}/${m[6]}`};
    // contratos: "17/02/2026" (o fim) ou "05/01/2027 22/01/2027" (vale a última data); "Revogado", "Deserto" ficam de fora
    const ds = [...t.matchAll(/(\d{2})\/(\d{2})\/(\d{4})/g)];
    if (!ds.length) return null;
    const u = ds[ds.length - 1];
    return {inicio: '', fim: `${u[3]}-${u[2]}-${u[1]}`, texto: `até ${u[1]}/${u[2]}/${u[3]}`};
  }
  // Os dois tipos de vigência que o site tem hoje (15/12/2026). Os textos mudam, a conta é a mesma.
  const TIPOS = {
    seguros: {um: 'veículo', varios: 'veículos', grupo: 'apólice', grupos: 'apólices', Grupos: 'Apólices', obj: 'seguro', titulo: 'SEGUROS', arq: 'SEGUROS', tipoPdf: 'RELATÓRIO DE SEGUROS',
      ref: 'Placa', origem: 'Vigência tirada do campo "Vigência" de cada veículo, no grupo Seguros do Controle de Contas.'},
    contratos: {um: 'contrato', varios: 'contratos', grupo: 'secretaria', grupos: 'secretarias', Grupos: 'Secretarias', obj: 'contrato', titulo: 'CONTRATOS', arq: 'CONTRATOS', tipoPdf: 'RELATÓRIO DE CONTRATOS',
      ref: 'Contrato', origem: 'Vigência tirada do campo "Vigência" de cada contrato, no grupo Licitação.'},
    // Multas: o prazo de cada multa em aberto no Controle de Multas (Ricardo, 15/12/2026: "o Pepe tem que saber tudo do site").
    multas: {um: 'multa', varios: 'multas', grupo: 'secretaria', grupos: 'secretarias', Grupos: 'Secretarias', obj: 'multa', titulo: 'MULTAS', arq: 'MULTAS', tipoPdf: 'RELATÓRIO DE MULTAS', fem: true,
      ref: 'Placa', col: 'Vencimento', origem: 'Prazo tirado do campo "Vencimento" de cada multa em aberto no Controle de Multas; sem vencimento, vale o prazo de defesa da notificação. Pagas e canceladas ficam de fora.'}
  };
  const tipoDe = d => TIPOS[d?.tipo] || TIPOS.seguros;
  // "Fulano LTDA, inscrita no CNPJ sob o nº ..." → "Fulano LTDA"
  const curto = t => String(t || '').split(/,?\s*(?:inscrit[ao]|pessoa jur[ií]dica|CNPJ)/i)[0].replace(/[\s,–-]+$/, '').trim();
  const temVigencia = r => !!vigencia(r);
  // Multas: "Vencimento" (2027-03-19 ou 19/03/2027); sem ele, o prazo de defesa escrito na observação ("PRAZO DE DEFESA 22/12/2026").
  function prazoMulta(r) {
    const v = campo(r, 'vencimento') || (r?.deadline_date ? String(r.deadline_date).slice(0, 10) : '');
    let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return {fim: `${m[1]}-${m[2]}-${m[3]}`, texto: `${m[3]}/${m[2]}/${m[1]}`, defesa: false};
    m = v.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) return {fim: `${m[3]}-${m[2]}-${m[1]}`, texto: `${m[1]}/${m[2]}/${m[3]}`, defesa: false};
    m = campo(r, 'observa').match(/prazo de defesa[^0-9]{0,40}(\d{2})\/(\d{2})\/(\d{4})/i);
    if (m) return {fim: `${m[3]}-${m[2]}-${m[1]}`, texto: `${m[1]}/${m[2]}/${m[3]} (defesa)`, defesa: true};
    return null;
  }
  const multaFechada = r => /^(paga|cancelada)$/i.test(campo(r, 'situacao') || (Number(r?.concluded) === 1 ? 'Paga' : ''));

  // ── o pedido em palavras ──
  const SIT = {venc: 'Vencidos', avencer: 'A vencer', emdia: 'Em dia'};
  /** "vencidos" · "a vencer" · "em dia" (ou '' = todos). */
  function lerSituacao(texto) {
    const n = ' ' + norm(texto) + ' ';
    if (/ (a vencer|vencendo|vence(m|ra|rao)? (em|nos|ate|ainda|este|esse|neste|nesse|proxim)|proxim[oa]s? (a|de) vencer|perto de vencer|para vencer|prestes a vencer|que vao vencer) /.test(n)) return 'avencer';
    if (/ (vencid[oa]s?|expirad[oa]s?|fora da vigencia|sem cobertura|venceram|venceu|atrasad[oa]s?|caducad[oa]s?|nao renovad[oa]s?) /.test(n)) return 'venc';
    if (/ (em dia|no prazo|dentro do prazo|vigentes?|ativ[oa]s|validos?|validas?|dentro da vigencia|com cobertura|cobertos?) /.test(n)) return 'emdia';
    return '';
  }
  const lerDias = texto => { const m = norm(texto).match(/\b(\d{1,3}) dias?\b/); return m ? Math.max(1, Math.min(365, Number(m[1]))) : 30; };
  // Palavras do pedido que não são o que procurar ("PDF dos seguros vencidos da educação" → educacao).
  const FORA = new Set(('pdf pdfs relatorio relatorios aqui chat conversa texto mensagem escrito tela lista listagem resumo quero queria preciso me mande manda mandar gera gerar gere ver mostrar mostra mostre envia enviar envie de do da dos das o a os as um uma uns umas e em no na nos nas com sem que qual quais quantos quantas todos todas tudo geral ' +
    'seguro seguros segurado segurados segurada seguradas apolice apolices vigencia vigencias cobertura coberturas situacao controle contas conta pepe por favor pf ' +
    'vencido vencidos vencida vencidas vencer vencendo vence vencem venceram venceu expirado expirados expirada expiradas fora dentro dia dias em ate proximos proximas prestes perto para pra vao ainda este esse neste nesse mes ' +
    'vigente vigentes ativo ativos ativa ativas valido validos valida validas coberto cobertos atrasado atrasados atrasada atrasadas caducado caducados nao renovado renovados ' +
    'multa multas infracao infracoes notificacao notificacoes autuacao autuacoes transito detran prazo prazos defesa aberto aberta abertas abertos pendente pendentes ' +
    'contrato contratos licitacao licitacoes processo processos ata atas registro registros preco precos fornecedor fornecedores ' +
    'veiculo veiculos carro carros frota frotas onibus automovel automoveis gostaria precisava poderia pode consegue oi ola bom boa tarde noite obrigado obrigada prefeitura municipal secretaria secretarias sec levantamento esta estao estejam tem tenho so somente apenas completo completa detalhado detalhada atual agora hoje meu minha nossos nossas').split(' '));
  const termos = texto => norm(texto).split(' ').filter(w => w.length > 1 && !FORA.has(w) && !/^\d+$/.test(w));
  /** Linha dos filtros com os nomes do sistema (vai no chat e no topo do PDF). */
  function filtroLabel(o) {
    // multas: os nomes do filtro da própria tela do Controle de Multas
    if (o.tipo === 'multas') {
      const ms = o.sit === 'venc' ? 'Situação: Vencidas' : o.sit === 'avencer' ? `Situação: Vencem em até ${o.dias || 30} dias` : o.sit === 'emdia' ? 'Situação: Em aberto, dentro do prazo' : 'Situação: Em aberto (todas)';
      return [ms, o.termos?.length ? `Busca: "${o.termos.join(' ')}"` : '', `Posição em ${br(o.hoje || hojeISO())}`].filter(Boolean).join(' · ');
    }
    const sit = o.sit === 'avencer' ? `Situação da vigência: A vencer em até ${o.dias || 30} dias` : o.sit ? `Situação da vigência: ${SIT[o.sit]}` : 'Situação da vigência: Todas';
    return [sit, o.termos?.length ? `Busca: "${o.termos.join(' ')}"` : '', `Posição em ${br(o.hoje || hojeISO())}`].filter(Boolean).join(' · ');
  }

  /** Separa os veículos de cada apólice (ou os contratos de cada secretaria) por situação.
   *  o = {tipo?: 'seguros' | 'contratos', secs, items, subitems, hoje, sit, dias, termos, gids?} */
  function dados(o) {
    const tipo = TIPOS[o.tipo] ? o.tipo : 'seguros';
    const hoje = o.hoje || hojeISO(), dias = o.dias || 30, ts = o.termos || [];
    const secs = new Map((o.secs || []).map(g => [g.id, g]));
    const gids = o.gids ? new Set(o.gids) : null;
    const items = new Map((o.items || []).filter(i => !gids || gids.has(i.atividade_id)).map(i => [i.id, i]));
    const todos = [];
    const subs = new Map((o.subitems || []).map(s => [s.id, s]));
    const vistos = new Set();
    let semPrazo = 0;
    // multas: cada lançamento do Controle de Multas é uma multa; o "grupo" é a secretaria do veículo
    if (tipo === 'multas') for (const it of items.values()) {
      if (multaFechada(it)) continue;
      const v = prazoMulta(it);
      if (!v) { semPrazo++; continue; }
      const d = diff(hoje, v.fim), sit = d < 0 ? 'venc' : d <= dias ? 'avencer' : 'emdia';
      const situacao = sit === 'venc' ? `Vencida há ${plural(-d, 'dia', 'dias')}` : sit === 'avencer' ? (d === 0 ? 'Vence hoje' : `Vence em ${plural(d, 'dia', 'dias')}`) : `No prazo (faltam ${d} dias)`;
      const sec = campo(it, 'secretaria') || 'SEM SECRETARIA', valor = campo(it, 'valor');
      todos.push({id: it.id, nome: campo(it, 'veiculo') || 'Veículo', placa: campo(it, 'placa'), numero: campo(it, 'auto de infracao'), seguradora: campo(it, 'orgao'), chassi: '', ano: '',
        uso: [campo(it, 'infracao') || String(it.description || ''), campo(it, 'orgao'), valor ? 'R$ ' + valor : ''].filter(Boolean).join(' · '), valor: Number(String(valor).replace(/\./g, '').replace(',', '.')) || 0,
        vig: v.texto, fim: v.fim, dias: d, sit, situacao, apolice: {id: 'sec:' + norm(sec), nome: sec.toUpperCase()}, grupo: secs.get(it.atividade_id)?.name || ''});
    }
    for (const s of tipo === 'multas' ? [] : o.subitems || []) {
      if ((s.parent_type === 'subitem') !== (tipo === 'contratos')) continue;
      const it = items.get(s.item_id);
      if (!it) continue;
      const v = vigencia(s);
      if (!v) continue;
      // contratos: o "grupo" é a secretaria/fundo (o subitem pai); a mesma linha importada duas vezes conta uma vez
      const pai = tipo === 'contratos' ? subs.get(s.parent_id) : null;
      const ap = pai ? {id: pai.id, description: pai.description, atividade_id: it.atividade_id} : it;
      if (tipo === 'contratos') { const k = norm([s.description, campo(s, 'contrato'), campo(s, 'fornecedor'), v.fim, ap.id].join('|')); if (vistos.has(k)) continue; vistos.add(k); }
      const d = diff(hoje, v.fim), sit = d < 0 ? 'venc' : d <= dias ? 'avencer' : 'emdia';
      const situacao = sit === 'venc' ? `Vencido há ${plural(-d, 'dia', 'dias')}` : sit === 'avencer' ? (d === 0 ? 'Vence hoje' : `Vence em ${plural(d, 'dia', 'dias')}`) : `Em dia (faltam ${d} dias)`;
      if (tipo === 'contratos') {
        const num = campo(s, 'contrato'), proc = campo(s, 'processo'), mod = campo(s, 'modalidade');
        todos.push({id: s.id, nome: String(s.description || campo(s, 'objeto') || 'Contrato').trim(), placa: num ? `Contrato ${num}` : proc ? `Processo ${proc}` : '', numero: num, seguradora: curto(campo(s, 'fornecedor')),
          chassi: proc, ano: '', uso: [curto(campo(s, 'fornecedor')), mod].filter(Boolean).join(' · '), vig: v.texto, fim: v.fim, dias: d, sit, situacao,
          apolice: {id: ap.id, nome: String(ap.description || 'Sem secretaria').trim()}, grupo: secs.get(it.atividade_id)?.name || ''});
        continue;
      }
      todos.push({id: s.id, nome: String(s.description || campo(s, 'placa') || 'Veículo').trim(), placa: campo(s, 'placa'), numero: campo(s, 'apolice'), seguradora: campo(s, 'seguradora'),
        chassi: campo(s, 'chassi'), ano: campo(s, 'ano'), uso: campo(s, 'uso') || campo(s, 'categoria'), vig: v.texto, fim: v.fim, dias: d, sit, situacao,
        apolice: {id: ap.id, nome: String(ap.description || 'Apólice').trim()}, grupo: secs.get(ap.atividade_id)?.name || ''});
    }
    const bate = x => { if (!ts.length) return true; const t = norm([x.nome, x.placa, x.numero, x.seguradora, x.chassi, x.uso, x.apolice.nome, x.grupo].join(' ')); return ts.every(w => t.includes(w)); };
    const achados = todos.filter(bate);
    const tot = {venc: 0, avencer: 0, emdia: 0, total: achados.length};
    achados.forEach(x => tot[x.sit]++);
    const lista = achados.filter(x => !o.sit || x.sit === o.sit).sort((a, b) => a.dias - b.dias || a.nome.localeCompare(b.nome));
    const porAp = new Map();
    for (const x of lista) { const a = porAp.get(x.apolice.id) || {id: x.apolice.id, nome: x.apolice.nome, grupo: x.grupo, veiculos: []}; a.veiculos.push(x); porAp.set(x.apolice.id, a); }
    const apolices = [...porAp.values()].sort((a, b) => a.veiculos[0].dias - b.veiculos[0].dias || a.nome.localeCompare(b.nome));
    // Para o "não achei": as apólices que existem, para oferecer.
    const todasAp = [...new Map(todos.map(x => [x.apolice.id, {id: x.apolice.id, nome: x.apolice.nome}])).values()];
    return {tipo, hoje, dias, sit: o.sit || '', termos: ts, tot, lista, apolices, existe: todos.length, semPrazo, valor: lista.reduce((a, x) => a + (x.valor || 0), 0), semBusca: !!ts.length && !achados.length, todasAp, filtro: filtroLabel({...o, tipo, hoje, dias, termos: ts})};
  }

  /** Frase de situação, a mesma no chat e no PDF. */
  function frase(d) {
    if (d.tipo === 'contratos') return fraseContratos(d);
    if (d.tipo === 'multas') return fraseMultas(d);
    const {tot} = d, n = d.lista.length;
    if (!n) return d.sit ? `Nenhum veículo ${d.sit === 'venc' ? 'com seguro vencido' : d.sit === 'avencer' ? `com seguro vencendo nos próximos ${d.dias} dias` : 'com seguro em dia'}${d.termos.length ? ' nessa busca' : ''}.` : 'Nenhum veículo com vigência cadastrada.';
    const nAp = d.apolices.length;
    if (d.sit === 'venc') return `${plural(n, 'veículo está', 'veículos estão')} com o seguro vencido, em ${plural(nAp, 'apólice', 'apólices')}.`;
    if (d.sit === 'avencer') return `${plural(n, 'veículo tem', 'veículos têm')} o seguro vencendo nos próximos ${d.dias} dias, em ${plural(nAp, 'apólice', 'apólices')}.`;
    if (d.sit === 'emdia') return `${plural(n, 'veículo está', 'veículos estão')} com o seguro em dia, em ${plural(nAp, 'apólice', 'apólices')}.`;
    return `${plural(tot.total, 'veículo', 'veículos')} em ${plural(nAp, 'apólice', 'apólices')}: ${tot.venc} vencido${tot.venc === 1 ? '' : 's'}, ${tot.avencer} a vencer em ${d.dias} dias e ${tot.emdia} em dia.`;
  }
  function fraseContratos(d) {
    const {tot} = d, n = d.lista.length, nG = d.apolices.length, em = `, em ${plural(nG, 'secretaria', 'secretarias')}.`;
    if (!n) return d.sit ? `Nenhum contrato ${d.sit === 'venc' ? 'vencido' : d.sit === 'avencer' ? `vencendo nos próximos ${d.dias} dias` : 'em dia'}${d.termos.length ? ' nessa busca' : ''}.` : 'Nenhum contrato com vigência cadastrada.';
    if (d.sit === 'venc') return `${plural(n, 'contrato está vencido', 'contratos estão vencidos')}` + em;
    if (d.sit === 'avencer') return `${plural(n, 'contrato vence', 'contratos vencem')} nos próximos ${d.dias} dias` + em;
    if (d.sit === 'emdia') return `${plural(n, 'contrato está', 'contratos estão')} em dia` + em;
    return `${plural(tot.total, 'contrato', 'contratos')} em ${plural(nG, 'secretaria', 'secretarias')}: ${tot.venc} vencido${tot.venc === 1 ? '' : 's'}, ${tot.avencer} a vencer em ${d.dias} dias e ${tot.emdia} em dia.`;
  }
  const reais = v => v.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
  function fraseMultas(d) {
    const {tot} = d, n = d.lista.length, nG = d.apolices.length, em = `, em ${plural(nG, 'secretaria', 'secretarias')}` + (d.valor ? ` (${reais(d.valor)})` : '') + '.';
    if (!n) return d.sit ? `Nenhuma multa ${d.sit === 'venc' ? 'vencida' : d.sit === 'avencer' ? `vencendo nos próximos ${d.dias} dias` : 'em aberto dentro do prazo'}${d.termos.length ? ' nessa busca' : ''}.` : 'Nenhuma multa em aberto com prazo.';
    if (d.sit === 'venc') return `${plural(n, 'multa está vencida', 'multas estão vencidas')}` + em;
    if (d.sit === 'avencer') return `${plural(n, 'multa vence', 'multas vencem')} nos próximos ${d.dias} dias` + em;
    if (d.sit === 'emdia') return `${plural(n, 'multa em aberto está', 'multas em aberto estão')} dentro do prazo` + em;
    return `${plural(tot.total, 'multa em aberto', 'multas em aberto')} em ${plural(nG, 'secretaria', 'secretarias')}${d.valor ? ` (${reais(d.valor)})` : ''}: ${tot.venc} vencida${tot.venc === 1 ? '' : 's'}, ${tot.avencer} a vencer em ${d.dias} dias e ${tot.emdia} no prazo.`;
  }
  const nomeArquivo = d => `${tipoDe(d).arq}-${d.sit === 'venc' ? (tipoDe(d).fem ? 'VENCIDAS' : 'VENCIDOS') : d.sit === 'avencer' ? 'A-VENCER' : d.sit === 'emdia' ? 'EM-DIA' : 'VIGENCIA'}-${br(d.hoje).replace(/\//g, '-')}.pdf`;

  /** PDF com o timbre da Prefeitura (mesmas peças do Controle de Contas: cabeçalho, situação, fichas, rodapé). */
  async function pdf(d) {
    const J = window.jspdf?.jsPDF, P = window.ccnPdf;
    if (!J || !P) throw new Error('jsPDF não carregado');
    const doc = new J({orientation: 'portrait', unit: 'mm', format: 'a4'}); (window.safePdf || (x => x))(doc);
    const W = 210, H = 297, mx = 10, w = W - mx * 2;
    let logo = null; try { logo = await window.loadB64?.('img/logo_sertania.png', 'png', 120); } catch (_) { /* sem logo */ }
    const T = tipoDe(d);
    const titulo = d.sit === 'venc' ? `${T.titulo} ${T.fem ? 'VENCIDAS' : 'VENCIDOS'}` : d.sit === 'avencer' ? `${T.titulo} A VENCER` : d.sit === 'emdia' ? `${T.titulo} ${T.fem ? 'NO PRAZO' : 'EM DIA'}` : d.tipo === 'contratos' ? 'CONTRATOS · VIGÊNCIA' : d.tipo === 'multas' ? 'MULTAS EM ABERTO · PRAZOS' : 'SEGUROS · VIGÊNCIA DAS APÓLICES';
    const header = () => P.header(doc, {W, title: titulo, sub: 'Filtros: ' + d.filtro, logo, tipo: T.tipoPdf});
    let y = header();
    // os filtros aplicados, bem visíveis no topo (regra do Ricardo, 13/12/2026)
    doc.setFillColor(240, 249, 255); doc.roundedRect(mx, y, w, 7, 1.4, 1.4, 'F');
    doc.setFont('helvetica', 'bold'); doc.setTextColor(12, 74, 110); P.fitText(doc, 'Filtros aplicados: ' + d.filtro, mx + 3, y + 4.7, w - 6, 8, 5.5);
    y += 9.5;
    const mood = d.sit === 'venc' ? (d.lista.length ? 'alert' : 'done') : d.sit === 'avencer' ? (d.lista.length ? 'focus' : 'done') : d.tot.venc ? 'alert' : d.tot.avencer ? 'focus' : 'done';
    y = P.situation(doc, {x: mx, y, w, mood, titulo: frase(d), frase: T.origem});
    y = P.kpis(doc, {x: mx, y, w, cards: [
      {label: T.Grupos, value: String(d.apolices.length), tone: 'total'},
      {label: T.varios[0].toUpperCase() + T.varios.slice(1), value: String(d.lista.length), sub: d.sit ? 'nesta lista' : 'com vigência', tone: 'total'},
      {label: T.fem ? 'Vencidas' : 'Vencidos', value: String(d.tot.venc), tone: d.tot.venc ? 'late' : 'zero'},
      {label: `A vencer (${d.dias} dias)`, value: String(d.tot.avencer), tone: d.tot.avencer ? 'pend' : 'zero'},
      {label: T.fem ? 'No prazo' : 'Em dia', value: String(d.tot.emdia), tone: d.tot.emdia ? 'paid' : 'zero'}]}) + 1;
    const cor = {venc: [159, 18, 57], avencer: [146, 64, 14], emdia: [4, 120, 87]};
    let num = 0;
    for (const a of d.apolices) {
      if (y > H - 40) { doc.addPage(); y = header(); }
      const v0 = a.veiculos[0], info = d.tipo === 'contratos' ? plural(a.veiculos.length, 'contrato', 'contratos')
        : d.tipo === 'multas' ? [plural(a.veiculos.length, 'multa', 'multas'), reais(a.veiculos.reduce((s, x) => s + (x.valor || 0), 0))].join('  ·  ')
        : [v0.numero && `Apólice nº ${v0.numero.replace(/\s*\(.*\)$/, '')}`, v0.seguradora, plural(a.veiculos.length, 'veículo', 'veículos')].filter(Boolean).join('  ·  ');
      doc.setFillColor(236, 247, 243); doc.roundedRect(mx, y, w, 9, 1.5, 1.5, 'F'); doc.setFillColor(14, 116, 144); doc.roundedRect(mx, y, 1.6, 9, .8, .8, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); const tw = doc.getTextWidth(info);
      doc.setTextColor(12, 74, 110); doc.text(info, W - mx - 3, y + 6, {align: 'right'});
      doc.setTextColor(11, 37, 64); P.fitText(doc, a.nome, mx + 4.5, y + 6.1, w - tw - 12, 10, 6.5);
      y += 10.5;
      doc.autoTable({startY: y, margin: {left: mx, right: mx, top: 24, bottom: 12}, ...P.table,
        head: [['Nº', d.tipo === 'contratos' ? 'Objeto e fornecedor' : d.tipo === 'multas' ? 'Veículo e infração' : 'Veículo', T.ref, T.col || 'Vigência', 'Situação']],
        body: a.veiculos.map(x => [String(++num), (d.tipo === 'contratos' && x.nome.length > 160 ? x.nome.slice(0, 157) + '…' : x.nome) + (x.uso ? `\n${x.uso}` : ''), (d.tipo === 'contratos' ? x.placa.replace(/^(Contrato|Processo) /, '') : x.placa) || '-', x.vig, x.situacao]),
        columnStyles: {0: {cellWidth: 9, halign: 'center'}, 2: {cellWidth: 20}, 3: {cellWidth: 40}, 4: {cellWidth: 38, fontStyle: 'bold'}},
        didParseCell: c => { if (c.section === 'body' && c.column.index === 4) { const x = a.veiculos[c.row.index]; if (x) c.cell.styles.textColor = cor[x.sit]; } },
        didDrawPage: data => { if (data.pageNumber > 1) header(); }});
      y = doc.lastAutoTable.finalY + 5;
    }
    if (d.tipo === 'multas' && d.semPrazo) { if (y > H - 20) { doc.addPage(); y = header(); } doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); doc.setTextColor(71, 85, 105); doc.text(`${plural(d.semPrazo, 'multa em aberto não tem', 'multas em aberto não têm')} vencimento nem prazo de defesa anotado e ficaram fora desta lista.`, mx, y + 2); y += 6; }
    if (!d.apolices.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(71, 85, 105); doc.text(`${T.fem ? 'Nenhuma' : 'Nenhum'} ${T.um} com esses filtros.`, mx, y + 4); }
    P.footer(doc, {W, H, text: 'PREFEITURA MUNICIPAL DE SERTÂNIA - GESTÃO DE ATIVIDADES · ' + T.titulo});
    doc.save(nomeArquivo(d));
  }

  const API = {TIPOS, curto, norm, vigencia, temVigencia, prazoMulta, multaFechada, lerSituacao, lerDias, termos, filtroLabel, dados, frase, pdf, nomeArquivo, SIT};
  if (typeof window !== 'undefined') window.segurosVig = API;
  globalThis.__segurosVig = API; // o Pepe do Telegram importa este arquivo direto (supabase/functions/telegram-bot/seguros.ts)
})();
