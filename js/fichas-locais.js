// Fichas dos locais do Controle de Contas (pedido do Ricardo, 17/12/2026): cada prédio numa tabelinha, com os números
// da Celpe e da Compesa no alto e, embaixo, TODAS as outras informações do cadastro dele.
// Um código só para tudo: a aba do Controle de Contas, o Pepe do site, o PDF e o Pepe do Telegram
// (o bot leva este arquivo junto, ver tools/bot-pdf-site.mjs). Por isso aqui não há nada de tela.
(function () {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const num = s => norm(s).replace(/ /g, '');
  const ef = r => { let e = r?.extra_fields; for (let k = 0; k < 2 && typeof e === 'string'; k++) { try { e = JSON.parse(e); } catch (_) { e = {}; } } return e && typeof e === 'object' && !Array.isArray(e) ? e : {}; };
  const plural = (n, um, v) => `${n} ${n === 1 ? um : v}`;
  const hojeBR = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`; };

  // Campos conhecidos, na ordem da ficha. Todo campo que não está aqui também sai, com o nome dele no cadastro.
  const CAMPOS = [
    {id: 'relogio', rot: 'Relógio da Celpe', re: /relogio/, serv: 'celpe'},
    {id: 'contrato', rot: 'Conta contrato (Celpe)', re: /^conta contrato$/, serv: 'celpe'},
    {id: 'contador', rot: 'Nº do contador', re: /^n? ?o? ?contador$|^medidor$/, serv: 'celpe'},
    {id: 'serie', rot: 'Nº de série do medidor', re: /serie do medidor/, serv: 'celpe'},
    {id: 'instalacao', rot: 'Instalação Neoenergia', re: /instalacao neoenergia|instalacao celpe/, serv: 'celpe'},
    {id: 'hidrometro', rot: 'Hidrômetro da Compesa', re: /hidrometro/, serv: 'agua'},
    {id: 'matricula', rot: 'Matrícula Compesa', re: /matricula compesa|contrato compesa/, serv: 'agua'},
    {id: 'sisar', rot: 'Inscrições SISAR', re: /sisar/, serv: 'agua'},
    {id: 'abastece', rot: 'Abastecimento de água', re: /^agua$|^abastecimento agua$/},
    {id: 'endereco', rot: 'Endereço', re: /^endereco( equipamento)?$/},
    {id: 'localidade', rot: 'Localidade', re: /^localidade$|^local$/},
    {id: 'distrito', rot: 'Distrito / povoado', re: /^distrito/},
    {id: 'regiao', rot: 'Região', re: /^regiao$/},
    {id: 'cep', rot: 'CEP', re: /^cep$/},
    {id: 'imovel', rot: 'Imóvel', re: /^imovel$/},
    {id: 'municipio', rot: 'Prédio do município', re: /^predio do municipio$/},
    {id: 'tipo', rot: 'Tipo', re: /^tipo$/},
    {id: 'responsavel', rot: 'Responsável', re: /^(gestor a|nome coordenador a|responsavel)$/},
    {id: 'contato', rot: 'Contato', re: /^(contato|whatsapp do responsavel)$/},
    {id: 'email', rot: 'E-mail', re: /^e mail$/},
    {id: 'outro', rot: 'Outro nome', re: /^outro nome$/}
  ];
  const POS = new Map(CAMPOS.map((c, i) => [c.id, i]));
  // marcações internas do sistema (nunca aparecem), o nome da secretaria (já está na faixa) e o nome da escola (é o título)
  const INTERNO = /^(item show|show|cadastro id|cadastro grupo|contas local id|seguro local id|agrupador|origem$|nomes antigos|geo |latitude|longitude|unidade vinculada|nome da escola)/;
  const MAIUS = /^[^a-z]*$/;
  const bonito = k => { const t = String(k).replace(/_/g, ' ').replace(/\s+/g, ' ').trim(); return MAIUS.test(t) && t.length > 4 ? t.charAt(0) + t.slice(1).toLowerCase() : t.charAt(0).toUpperCase() + t.slice(1); };

  /** Todos os campos preenchidos do local: os do Controle de Contas e os da ficha em Cadastros, sem repetir. */
  function campos(local, cads) {
    cads = [].concat(cads || []);
    const out = [], visto = new Map();
    const por = (k, v) => {
      if (v === null || v === undefined || typeof v === 'object') return;
      const valor = String(v).replace(/\s+/g, ' ').trim(), nk = norm(k);
      if (!valor || valor === '0' || INTERNO.test(nk)) return;
      const c = CAMPOS.find(x => x.re.test(nk)), id = c ? c.id : 'x:' + nk, antes = visto.get(id);
      if (antes) { // o mesmo campo nos dois lugares: guarda os dois só quando o conteúdo é mesmo diferente
        const a = antes.valores.map(num), b = num(valor);
        if (!b || a.some(x => x.includes(b))) return;
        const menor = a.findIndex(x => b.includes(x));
        if (menor >= 0) antes.valores[menor] = valor; else antes.valores.push(valor);
        return;
      }
      const f = {id, rot: c ? c.rot : bonito(k), valores: [valor], serv: c?.serv || ''};
      visto.set(id, f); out.push(f);
    };
    for (const r of [local, ...cads]) if (r) for (const [k, v] of Object.entries(ef(r))) por(k, v);
    // o "contador" das fichas da Saúde e da Educação costuma ser a própria conta contrato: só aparece se trouxer número novo
    const ct = visto.get('contador');
    if (ct) {
      const ja = ['relogio', 'contrato'].flatMap(i => visto.get(i)?.valores || []).map(num);
      ct.valores = ct.valores.filter(v => !ja.includes(num(v)));
      if (!ct.valores.length) out.splice(out.indexOf(ct), 1);
    }
    // "Albuquerque Né" na localidade, no distrito e na região: uma vez basta
    for (const id of ['localidade', 'distrito']) { const f = visto.get(id); if (f && f.valores.every(v => num(norm(v)) === num(norm(visto.get('regiao')?.valores[0])) || (id === 'distrito' && visto.get('localidade') && num(norm(v)) === num(norm(visto.get('localidade').valores[0]))))) out.splice(out.indexOf(f), 1); }
    const obs = [...new Set([local, ...cads].map(r => r?.observacao).map(t => String(t || '').replace(/\s+/g, ' ').trim()).filter(Boolean))];
    if (obs.length) out.push({id: 'obs', rot: 'Observação', valores: obs, serv: ''});
    const p = f => f.id === 'obs' ? 999 : POS.has(f.id) ? POS.get(f.id) : 100;
    return out.map((f, i) => ({...f, i, valor: f.valores.join(' · ')})).sort((a, b) => p(a) - p(b) || a.i - b.i);
  }

  const SIT = {'': 'Todos os locais', com: 'Com número da Celpe ou da Compesa', celpe: 'Com número da Celpe', agua: 'Com número da Compesa ou SISAR', 'sem-celpe': 'Falta o número da Celpe', 'sem-agua': 'Falta o número da Compesa'};
  const passa = {'': () => true, com: x => x.celpe || x.agua, celpe: x => x.celpe, agua: x => x.agua, 'sem-celpe': x => !x.celpe, 'sem-agua': x => !x.agua};
  const MODO = {fichas: 'Uma tabelinha por local', lista: 'Tabela corrida'};
  const ehControle = g => !/seguro|veiculo|frota/.test(norm(g?.name)); // seguros e veículos também usam o controle de contas, mas não são prédios

  /** o = {secs, items, subitems, gids?, sit, sec, termos, modo} */
  function dados(o) {
    const gids = new Set(o.gids || (o.secs || []).filter(ehControle).map(g => g.id)), ts = (o.termos || []).map(norm).filter(Boolean);
    const items = new Map((o.items || []).map(i => [i.id, i])), todos = [], doLocal = new Map();
    // dois cadastros no mesmo prédio (ex.: duas USF juntas durante a reforma): o local traz as informações dos dois
    for (const i of items.values()) { const l = ef(i).contas_local_id; if (l) doLocal.set(l, [...(doLocal.get(l) || []), i]); }
    for (const s of o.subitems || []) {
      if (s.parent_type === 'subitem') continue;
      const cat = items.get(s.item_id); if (!cat || !gids.has(cat.atividade_id)) continue;
      const e = ef(s), oficial = items.get(e.cadastro_id), cs = campos(s, oficial || doLocal.get(s.id));
      const x = {id: s.id, nome: String(oficial?.description || s.description || 'Local').trim(), campos: cs, celpe: cs.some(f => f.serv === 'celpe'), agua: cs.some(f => f.serv === 'agua')};
      if ((e.agrupador === true || e.agrupador === 'true') && !x.celpe && !x.agua) continue; // "OUTROS", "ILUMINAÇÃO PÚBLICA": resumo, não é um lugar
      x.sec = String(Object.entries(e).find(([k, v]) => norm(k) === 'unidade vinculada' && String(v || '').trim())?.[1] || cat.description || 'Sem secretaria').trim().toUpperCase();
      const t = norm([x.nome, s.description, x.sec, cat.description, ...cs.map(f => f.valor)].join(' ')), tn = cs.map(f => num(f.valor)).join(' ');
      if (ts.length && !ts.every(w => t.includes(w) || (/\d{4}/.test(w) && tn.includes(num(w))))) continue;
      todos.push(x);
    }
    const secNomes = [...new Set(todos.map(x => x.sec))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const base = o.sec ? todos.filter(x => x.sec === o.sec) : todos;
    const sit = passa[o.sit] ? o.sit : '', lista = base.filter(passa[sit]).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const grupos = secNomes.map(n => ({nome: n, locais: lista.filter(x => x.sec === n)})).filter(g => g.locais.length);
    const tot = {todos: base.length, celpe: base.filter(x => x.celpe).length, agua: base.filter(x => x.agua).length};
    const modo = o.modo === 'lista' ? 'lista' : 'fichas';
    const filtro = [`Locais: ${SIT[sit]}`, `Secretaria: ${o.sec || 'Todas'}`, ts.length ? `Busca: "${(o.termos || []).join(' ')}"` : '', `Posição em ${hojeBR()}`].filter(Boolean).join(' · ');
    return {sit, sec: o.sec || '', termos: o.termos || [], modo, lista, grupos, secNomes, tot, filtro, semBusca: !!ts.length && !todos.length};
  }
  function frase(d) {
    const n = d.lista.length;
    if (!n) return 'Nenhum local com esses filtros.';
    const em = d.grupos.length > 1 ? ` em ${d.grupos.length} secretarias` : '';
    return `${plural(n, 'local', 'locais')}${em}: ${d.lista.filter(x => x.celpe).length} com número da Celpe e ${d.lista.filter(x => x.agua).length} com número da água.`;
  }

  // ── o pedido em palavras (o mesmo no site e no Telegram) ──
  const RE_NUM = / (relogios?|hidrometros?|medidor(es)?|contador(es)?|contas? contratos?|matriculas? (da |das )?compesa|numeros? (da|do|das|dos) (celpe|compesa|neoenergia)) /;
  const RE_FICHA = / (fichas?|cadastros?|informac(ao|oes)|dados|relatorio especial|relatorios especiais) (complet[oa]s? )?(d[eoa]s? )?(tod[oa]s )?([oa]s )?(locais|predios?|local|estabelecimentos?)( |$)/;
  const NAO = / (leituras?|pag[oa]s?|a pagar|vencid[oa]s?|faturas?|boletos?|trocar?|troca|instalar|ligacao|como|cadastrar|cadastre|lancar|lance|editar|atrasad[oa]s?|consumo) /;
  const PEDE = / (pdf|relatorios?|lista|listagem|tabelas?|tabelinhas?|fichas?|numeros?|tod[oa]s|qual|quais|quero|me (manda|mande|passa|passe|envia|envie|diz|diga)|mostra|mostre|gera|gere|sem|falta|faltam|faltando) /;
  const FORA = new Set(('pdf pdfs relatorio relatorios especial especiais ficha fichas tabela tabelas tabelinha tabelinhas lista listagem corrida numero numeros relogio relogios hidrometro hidrometros medidor medidores contador contadores matricula matriculas conta contas contrato contratos ' +
    'celpe neoenergia compesa sisar luz energia agua cadastro cadastros informacao informacoes dados local locais predio predios lugar lugares estabelecimento estabelecimentos completo completa completos completas controle ' +
    'quero queria preciso me mande manda mandar gera gerar gere ver mostrar mostra mostre envia enviar envie passa passe diz diga qual quais quantos quantas que o a os as e de do da dos das em no na nos nas um uma com sem por para pra favor pf aqui chat texto pepe ' +
    'todo todos toda todas tudo cada so somente apenas falta faltam faltando tem tenham nao esta estao sao eh secretaria secretarias prefeitura municipio oi ola bom boa dia tarde noite').split(' '));
  const termos = t => norm(t).split(' ').filter(w => w.length > 1 && !FORA.has(w));
  /** "PDF dos relógios dos prédios", "ficha dos locais da saúde", "qual o relógio do matadouro novo" → {sit, modo, termos}; null = não é isso. */
  function lerPedido(texto) {
    const n = ' ' + norm(texto) + ' ';
    const nums = RE_NUM.test(n), ficha = RE_FICHA.test(n);
    if ((!nums && !ficha) || NAO.test(n)) return null;
    if (nums && !ficha && !PEDE.test(n) && !/^ (relogios|hidrometros|medidores|conta contrato|contas contrato|numeros?) /.test(n)) return null;
    const sem = / (sem|falta|faltam|faltando|nao tem|nao tenham) /.test(n);
    const agua = / (compesa|hidrometros?|agua|sisar) /.test(n), luz = / (celpe|neoenergia|luz|energia|contas? contratos?) /.test(n), semQual = sem && !luz && !agua && / (relogios?|medidor(es)?|contador(es)?) /.test(n);
    const ts = termos(texto);
    const sit = sem && agua && !luz ? 'sem-agua' : semQual || (sem && luz && !agua) ? 'sem-celpe' : sem || ts.length || ficha ? '' : agua && !luz && !/ relogios? .*hidrometros? /.test(n) ? 'agua' : luz && !agua ? 'celpe' : 'com';
    return {sit, modo: / (lista|listagem|tabela|corrida) /.test(n) ? 'lista' : 'fichas', termos: ts};
  }

  const slug = s => norm(s).toUpperCase().replace(/ /g, '-');
  const nomeArquivo = d => ['FICHAS-DOS-LOCAIS', d.sit && {com: 'COM-NUMERO', celpe: 'CELPE', agua: 'COMPESA', 'sem-celpe': 'FALTA-CELPE', 'sem-agua': 'FALTA-COMPESA'}[d.sit], d.sec && slug(d.sec), d.termos.length && slug(d.termos.join(' ')).slice(0, 40), hojeBR().replace(/\//g, '-')].filter(Boolean).join('-') + '.pdf';

  /** Linhas da tabelinha: Celpe e Compesa sempre aparecem (mesmo faltando), depois tudo o que houver. */
  function linhas(x) {
    const L = x.campos.map(f => ({id: f.id, rot: f.rot, valor: f.valor, serv: f.serv}));
    if (!x.agua) { const i = L.findIndex(f => f.serv !== 'celpe'); L.splice(i < 0 ? L.length : i, 0, {id: 'hidrometro', rot: 'Hidrômetro da Compesa', valor: 'não informado', serv: 'agua', falta: true}); }
    if (!x.celpe) L.unshift({id: 'relogio', rot: 'Relógio da Celpe', valor: 'não informado', serv: 'celpe', falta: true});
    return L;
  }

  /** PDF com o timbre da Prefeitura (mesmas peças do Controle de Contas: cabeçalho, situação, números, rodapé). */
  async function pdf(d) {
    const J = window.jspdf?.jsPDF, P = window.ccnPdf;
    if (!J || !P) throw new Error('jsPDF não carregado');
    const lista = d.modo === 'lista', doc = new J({orientation: lista ? 'landscape' : 'portrait', unit: 'mm', format: 'a4'}); (window.safePdf || (x => x))(doc);
    const W = lista ? 297 : 210, H = lista ? 210 : 297, mx = 10, w = W - mx * 2, fim = H - 13;
    let logo = null; try { logo = await window.loadB64?.('img/logo_sertania.png', 'png', 120); } catch (_) { /* sem logo */ }
    const header = () => P.header(doc, {W, title: 'FICHAS DOS LOCAIS · CELPE, COMPESA E CADASTRO', sub: 'Filtros: ' + d.filtro, logo, tipo: 'CADASTRO DOS LOCAIS'});
    const nova = () => { doc.addPage(); return header() + 1; };
    let y = header();
    doc.setFillColor(240, 249, 255); doc.roundedRect(mx, y, w, 7, 1.4, 1.4, 'F');
    doc.setFont('helvetica', 'bold'); doc.setTextColor(12, 74, 110); P.fitText(doc, 'Filtros aplicados: ' + d.filtro, mx + 3, y + 4.7, w - 6, 8, 5.5);
    y += 9.5;
    y = P.situation(doc, {x: mx, y, w, mood: 'calm', titulo: frase(d), frase: 'Números da Celpe e da Compesa primeiro; depois, as demais informações do cadastro de cada local.'});
    const nC = d.lista.filter(x => x.celpe).length, nA = d.lista.filter(x => x.agua).length, n = d.lista.length;
    y = P.kpis(doc, {x: mx, y, w, cards: [{label: 'Secretarias', value: String(d.grupos.length), tone: 'total'}, {label: 'Locais', value: String(n), tone: 'total'},
      {label: 'Com Celpe', value: String(nC), sub: n - nC ? `faltam ${n - nC}` : 'todos', tone: n - nC ? 'pend' : 'paid'}, {label: 'Com Compesa ou SISAR', value: String(nA), sub: n - nA ? `faltam ${n - nA}` : 'todos', tone: n - nA ? 'pend' : 'paid'}]}) + 1;
    const faixa = (g, cont) => {
      doc.setFillColor(236, 247, 243); doc.roundedRect(mx, y, w, 7, 1.3, 1.3, 'F'); doc.setFillColor(14, 116, 144); doc.roundedRect(mx, y, 1.6, 7, .8, .8, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.6); doc.setTextColor(12, 74, 110); doc.text(plural(g.locais.length, 'local', 'locais'), W - mx - 3, y + 4.7, {align: 'right'});
      doc.setTextColor(11, 37, 64); P.fitText(doc, g.nome + (cont ? ' (continuação)' : ''), mx + 4.5, y + 4.8, w - 35, 9.5, 6.5);
      y += 8.5;
    };
    let seq = 0;
    if (lista) for (const g of d.grupos) {
      if (y > H - 35) y = nova();
      faixa(g);
      const cel = (x, ...ids) => x.campos.filter(f => ids.includes(f.id)).map(f => f.valor).join('\n') || '-';
      const FIXOS = ['relogio', 'contrato', 'hidrometro', 'matricula', 'sisar', 'endereco', 'localidade', 'distrito', 'regiao'];
      doc.autoTable({startY: y, margin: {left: mx, right: mx, top: 24, bottom: 13}, ...P.table, rowPageBreak: 'avoid',
        head: [['Nº', 'Local', 'Relógio da Celpe', 'Conta contrato', 'Hidrômetro Compesa', 'Matrícula / SISAR', 'Onde fica', 'Demais informações']],
        body: g.locais.map(x => [String(++seq), x.nome, cel(x, 'relogio'), cel(x, 'contrato'), cel(x, 'hidrometro'), cel(x, 'matricula', 'sisar'), [...new Set(x.campos.filter(f => ['endereco', 'localidade', 'distrito', 'regiao'].includes(f.id)).map(f => f.valor))].join(' · ') || '-',
          x.campos.filter(f => !FIXOS.includes(f.id)).map(f => `${f.rot}: ${f.valor}`).join(' · ') || '-']),
        columnStyles: {0: {cellWidth: 9, halign: 'center'}, 1: {cellWidth: 52, fontStyle: 'bold'}, 2: {cellWidth: 27}, 3: {cellWidth: 25}, 4: {cellWidth: 25}, 5: {cellWidth: 28}, 6: {cellWidth: 45}},
        didDrawPage: data => { if (data.pageNumber > 1) header(); }});
      y = doc.lastAutoTable.finalY + 4;
    }
    else {
      // duas colunas que se enchem sozinhas: cada tabelinha vai para a coluna mais alta e nenhuma é cortada entre folhas
      const gap = 4, cw = (w - gap) / 2, rw = 31, vw = cw - rw - 5, lh = 3.1;
      const medir = x => {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2); const tit = doc.splitTextToSize(x.nome, cw - 13);
        const L = linhas(x).map(f => { doc.setFont('helvetica', f.serv ? 'bold' : 'normal'); doc.setFontSize(7.4); const v = doc.splitTextToSize(f.valor, vw); doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); const r = doc.splitTextToSize(f.rot, rw - 3); return {...f, v, r, h: Math.max(v.length, r.length) * lh + 1.5}; });
        const ht = tit.length * 3.5 + 2.6;
        return {x, tit, L, ht, h: ht + L.reduce((s, f) => s + f.h, 0)};
      };
      const desenha = (m, px, y, k) => {
        doc.setFillColor(16, 94, 74); doc.rect(px, y, cw, m.ht, 'F');
        doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2); doc.text(m.tit, px + 2, y + 4);
        doc.setFontSize(6.8); doc.text(String(k), px + cw - 2, y + 4, {align: 'right'});
        let yy = y + m.ht; doc.setLineWidth(.15); doc.setDrawColor(206, 220, 214);
        m.L.forEach((f, i) => {
          const fundo = f.falta ? [255, 251, 235] : f.serv === 'celpe' ? [254, 249, 231] : f.serv === 'agua' ? [236, 246, 254] : i % 2 ? [248, 251, 250] : [255, 255, 255];
          doc.setFillColor(...fundo); doc.rect(px, yy, cw, f.h, 'F'); doc.line(px, yy + f.h, px + cw, yy + f.h);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(71, 85, 105); doc.text(f.r, px + 2, yy + 3.1);
          doc.setFont('helvetica', f.serv && !f.falta ? 'bold' : 'normal'); doc.setFontSize(7.4); doc.setTextColor(...(f.falta ? [146, 64, 14] : [17, 34, 51])); doc.text(f.v, px + rw + 2, yy + 3.1);
          yy += f.h;
        });
        doc.setDrawColor(150, 180, 168); doc.setLineWidth(.2); doc.rect(px, y, cw, m.h); doc.setDrawColor(206, 220, 214); doc.line(px + rw, y + m.ht, px + rw, yy);
      };
      for (const g of d.grupos) {
        let col = null;
        for (const m of g.locais.map(medir)) {
          if (!col) { if (y + 8.5 + m.h > fim) y = nova(); faixa(g); col = [y, y]; }
          let k = col[1] < col[0] - .1 ? 1 : 0;
          if (col[k] + m.h > fim) { y = nova(); faixa(g, true); col = [y, y]; k = 0; }
          desenha(m, mx + k * (cw + gap), col[k], ++seq);
          col[k] += m.h + 3;
        }
        y = Math.max(...col);
        y += 1.5;
      }
    }
    if (!d.lista.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(71, 85, 105); doc.text('Nenhum local com esses filtros.', mx, y + 4); }
    P.footer(doc, {W, H, text: 'PREFEITURA MUNICIPAL DE SERTÂNIA - GESTÃO DE ATIVIDADES · CADASTRO DOS LOCAIS'});
    doc.save(nomeArquivo(d));
  }

  const API = {norm, campos, linhas, dados, frase, lerPedido, termos, pdf, nomeArquivo, ehControle, SIT, MODO};
  if (typeof window !== 'undefined') window.fichasLocais = API;
  globalThis.__fichasLocais = API; // o Pepe do Telegram importa este arquivo direto (supabase/functions/telegram-bot/fichas.ts)
})();
