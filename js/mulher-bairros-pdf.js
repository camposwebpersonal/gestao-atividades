// 📍 CUIDADO POR BAIRRO · PDF da Secretaria da Mulher (pedido do Ricardo, 23/12/2026), com o timbre da Prefeitura e os
// filtros aplicados no topo. O site (js/mulher-bairros.js) e o PEPE do Telegram (pelo pacote tools/bot-pdf-site.mjs)
// usam este mesmo código. Aqui nada é buscado: os lançamentos chegam prontos (lancamentosMulher) e já filtrados pelo
// acesso de quem pediu.
import {drawCompactHeader, drawSituacao, pdfSafe, safePdf} from './pdf-records.js?v=71d7bd18';
import {tabelaCompacta} from './pdf-tabela.js?v=a899e466';
import {TIPOS_LUGAR, ORDEM_TIPOS, agruparB, fraseB} from './mulher-bairros-dados.js?v=6dd94f04';
export * from './mulher-bairros-dados.js?v=6dd94f04';

const arquivo = nome => String(nome || 'MULHER-POR-BAIRRO').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase();
const dBR = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

/**
 * PDF do acompanhamento por bairro.
 * lista: [{cat, titulo, data, bairro: {nome, tipo, herdado}|null}] · opts: {filtros: ['Período: …', …], detalhe: true (lista dos lançamentos de cada lugar), nome}
 */
export async function gerarMulherBairrosPdf(lista, opts = {}) {
  const toast = window.toast || (() => {});
  if (!window.jspdf?.jsPDF) { toast('O gerador de PDF ainda não carregou. Recarregue a página.', 'error'); return; }
  const {jsPDF} = window.jspdf, doc = new jsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true});
  safePdf(doc);
  const W = 297, H = 210, mx = 10, cw = W - mx * 2, footer = 8, band = 9, topo = band + 3.5, fundo = H - footer - 3;
  const emitido = new Date().toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
  const logo = await window.loadB64?.('img/logo_sertania.png', 'png', 120).catch(() => null);
  const fonte = (s, b = false, c = [27, 45, 61]) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(s); doc.setTextColor(...c); };
  const faixa = () => {
    doc.setFillColor(250, 247, 255); doc.rect(0, 0, W, band, 'F');
    doc.setFillColor(124, 58, 237); doc.rect(0, band - 0.6, W * 0.6, 0.6, 'F'); doc.setFillColor(13, 148, 136); doc.rect(W * 0.6, band - 0.6, W * 0.4, 0.6, 'F');
    let lx = mx;
    if (logo) { const h = 6.4, w = h * logo.w / logo.h; doc.addImage(logo.d, 'PNG', mx, 1.1, w, h, 'mb-logo', 'FAST'); lx += w + 2.5; }
    fonte(7.4, true, [46, 16, 101]); doc.text(pdfSafe('PREFEITURA MUNICIPAL DE SERTÂNIA  ·  SECRETARIA DA MULHER  ·  CUIDADO POR BAIRRO'), lx, 5.6);
    fonte(6.8, false, [84, 84, 110]); doc.text('Emitido em ' + emitido, W - mx, 5.6, {align: 'right'});
  };
  faixa();
  const r = agruparB(lista);
  let y = drawCompactHeader(doc, mx, topo, cw, 'SECRETARIA DA MULHER · ACOMPANHAMENTO POR BAIRRO E DISTRITO', [
    {value: r.total, label: r.total === 1 ? 'lançamento' : 'lançamentos', color: [76, 29, 149]},
    {value: r.lugares, label: r.lugares === 1 ? 'lugar' : 'lugares', color: [12, 74, 128]},
    {value: r.porTipo.bairro, label: 'na cidade', color: [91, 33, 182]},
    {value: r.comBairro - r.porTipo.bairro, label: 'distritos e zona rural', color: [8, 81, 71]},
    {value: r.sem, label: 'sem bairro', color: [122, 72, 0]},
  ]) - 0.6;
  const filtros = (opts.filtros || []).filter(Boolean);
  fonte(7.6, true, [59, 7, 100]);
  const l = doc.splitTextToSize(pdfSafe('Filtros aplicados: ' + (filtros.length ? filtros.join('  ·  ') : 'nenhum (todos os lançamentos)')), cw); doc.text(l, mx, y + 2.6); y += l.length * 3.3 + 1.8;
  fonte(7, true, [153, 27, 27]); doc.text(pdfSafe('DOCUMENTO SIGILOSO · dados de mulheres atendidas pela Secretaria da Mulher · uso restrito da Secretaria'), mx, y + 2.2); y += 4.4;
  y = drawSituacao(doc, mx, y, cw, fraseB(r), !r.total ? 'calm' : r.sem ? 'focus' : 'done');

  // 1) resumo: uma linha por lugar, separada por região, com as colunas de cada tipo de lançamento
  const cats = r.cats.slice(0, 7), outros = r.cats.slice(7);
  const cols = [{h: 'Bairro ou distrito', bold: true}, {h: 'Região'}, ...cats.map(c => ({h: c, keep: true})), ...(outros.length ? [{h: 'Outros', keep: true}] : []), {h: 'Mulheres', keep: true}, {h: 'Total', keep: true, bold: true}];
  const linha = b => [b.nome, TIPOS_LUGAR[b.tipo].um, ...cats.map(c => String(b.cats[c] || '')), ...(outros.length ? [String(outros.reduce((s, c) => s + (b.cats[c] || 0), 0) || '')] : []), String(b.mulheres || ''), String(b.total)];
  ORDEM_TIPOS.forEach(t => {
    const bs = r.bairros.filter(b => b.tipo === t); if (!bs.length) return;
    const tot = bs.reduce((s, b) => s + b.total, 0);
    y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `${TIPOS_LUGAR[t].nome} (${bs.length}) · ${tot} lançamento${tot === 1 ? '' : 's'}`, tom: 'calm', cols,
      rows: bs.map(b => ({tom: 'done', cells: linha(b)})), novaFolha: faixa}) + 3;
  });
  if (r.sem) y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `Sem bairro informado (${r.sem}) · para a equipe completar`, tom: 'pend',
    cols: [{h: 'Lançamento', bold: true}, {h: 'Tipo'}, {h: 'Data', keep: true}], rows: lista.filter(x => !x.bairro).slice(0, 300).map(x => ({tom: 'pend', cells: [x.titulo, x.cat, dBR(x.data)]})), novaFolha: faixa}) + 3;

  // 2) detalhe: os lançamentos de cada lugar (quando é um lugar só ou a lista é curta)
  if (opts.detalhe) r.bairros.forEach(b => {
    const meus = lista.filter(x => x.bairro && x.bairro.nome === b.nome).sort((a, c) => String(c.data).localeCompare(String(a.data)));
    y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `Lançamentos em ${b.nome} (${meus.length})`, tom: 'calm',
      cols: [{h: 'Data', keep: true}, {h: 'Lançamento', bold: true}, {h: 'Tipo'}, {h: 'Bairro'}],
      rows: meus.map(x => ({tom: 'done', cells: [dBR(x.data), x.titulo, x.cat, x.bairro.herdado ? 'da ficha da mulher' : '']})), novaFolha: faixa}) + 3;
  });
  window.pdfRodape?.todas(doc, {h: footer, cor: [76, 29, 149], secretaria: 'Secretaria da Mulher'});
  doc.save(arquivo(opts.nome || 'MULHER-CUIDADO-POR-BAIRRO') + '-' + new Date().toISOString().slice(0, 10) + '.pdf');
  toast('📄 PDF do cuidado por bairro gerado!', 'success');
}
