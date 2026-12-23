// 🌺 SECRETARIA DA MULHER DE PERNAMBUCO · AÇÕES E EVENTOS · PDF da agenda (pedido do Ricardo, 23/12/2026), com o timbre
// da Prefeitura e os filtros aplicados no topo. O site (js/acoes-mulher.js) e o PEPE do Telegram (pelo pacote
// tools/bot-pdf-site.mjs) usam este mesmo código. Aqui nada é buscado: os eventos chegam prontos e já filtrados pelo acesso.
import {drawCompactHeader, drawSituacao, pdfSafe, safePdf} from './pdf-records.js?v=71d7bd18';
import {tabelaCompacta} from './pdf-tabela.js?v=795b600c';
import {valEv, bairroEv, porBairroEv, parceirosEv, tituloEv, dataEv, horaBrEv, dataBrEv, situacaoEv, quandoEv, ordenarEv, resumoEv, fraseEv, diaSemanaEv} from './acoes-mulher-dados.js?v=e1e73b9e';
export * from './acoes-mulher-dados.js?v=e1e73b9e';

const arquivo = nome => String(nome || 'ACOES-E-EVENTOS-MULHER').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase();
const SIT = {hoje: ['Hoje', 'star'], proximo: ['Próximo', 'doing'], semdata: ['Data a definir', 'pending'], passado: ['Realizado', 'done']};
const COLS = [{h: 'Data', keep: true}, {h: 'Hora'}, {h: 'Ação ou evento', bold: true}, {h: 'Local'}, {h: 'Finalidade', maxLinhas: 8}, {h: 'Público-alvo', maxLinhas: 5}, {h: 'Parceiros', maxLinhas: 5}, {h: 'Situação', pill: true, keep: true}];
const linha = (r, now) => {
  const s = situacaoEv(r, now).s, d = dataEv(r);
  return {tom: SIT[s][1], cells: [d ? `${dataBrEv(d)} (${diaSemanaEv(d).replace('-feira', '')})` : 'a definir', horaBrEv(r), tituloEv(r), valEv(r, 'Local'), valEv(r, 'Finalidade'), valEv(r, 'Público-alvo'), parceirosEv(r).join(', '),
    s === 'proximo' ? `${SIT[s][0]} · ${quandoEv(r, now)}` : SIT[s][0]].map(c => c == null ? '' : String(c))};
};

/**
 * PDF da agenda de ações e eventos, com o timbre da Prefeitura e os filtros aplicados no topo.
 * regs: itens do grupo · opts: {filtros: ['Situação: …', 'Período: …', 'Busca: …'], nome: 'arquivo', now}
 */
export async function gerarAcoesMulherPdf(regs, opts = {}) {
  const toast = window.toast || (() => {});
  if (!window.jspdf?.jsPDF) { toast('O gerador de PDF ainda não carregou. Recarregue a página.', 'error'); return; }
  const now = opts.now || Date.now();
  const {jsPDF} = window.jspdf, doc = new jsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true});
  safePdf(doc);
  const W = 297, H = 210, mx = 10, cw = W - mx * 2, footer = 8, band = 9, topo = band + 3.5, fundo = H - footer - 3;
  const emitido = new Date(now).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Recife'});
  const logo = await window.loadB64?.('img/logo_sertania.png', 'png', 120).catch(() => null);
  const fonte = (s, b = false, c = [27, 45, 61]) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(s); doc.setTextColor(...c); };
  const faixa = () => {
    doc.setFillColor(255, 247, 250); doc.rect(0, 0, W, band, 'F');
    doc.setFillColor(190, 24, 93); doc.rect(0, band - 0.6, W * 0.55, 0.6, 'F'); doc.setFillColor(124, 58, 237); doc.rect(W * 0.55, band - 0.6, W * 0.45, 0.6, 'F');
    let lx = mx;
    if (logo) { const h = 6.4, w = h * logo.w / logo.h; doc.addImage(logo.d, 'PNG', mx, 1.1, w, h, 'ae-logo', 'FAST'); lx += w + 2.5; }
    fonte(7.4, true, [80, 7, 36]); doc.text(pdfSafe('PREFEITURA MUNICIPAL DE SERTÂNIA  ·  SECRETARIA DA MULHER  ·  AÇÕES E EVENTOS COM A SECRETARIA DA MULHER DE PERNAMBUCO'), lx, 5.6);
    fonte(6.8, false, [84, 84, 110]); doc.text('Emitido em ' + emitido, W - mx, 5.6, {align: 'right'});
  };
  faixa();
  const lista = ordenarEv(regs, now), r = resumoEv(lista, now);
  let y = drawCompactHeader(doc, mx, topo, cw, 'SECRETARIA DA MULHER DE PERNAMBUCO · AÇÕES E EVENTOS', [
    {value: r.hoje || null, label: 'hoje', color: [157, 23, 77]},
    {value: r.proximo || null, label: r.proximo === 1 ? 'próximo' : 'próximos', color: [12, 74, 128]},
    {value: r.semdata || null, label: 'sem data', color: [122, 72, 0]},
    {value: r.passado || null, label: r.passado === 1 ? 'realizado' : 'realizados', color: [21, 100, 70]},
  ]) - 0.6;
  const filtros = (opts.filtros || []).filter(Boolean);
  fonte(7.6, true, [80, 7, 36]);
  const l = doc.splitTextToSize(pdfSafe('Filtros aplicados: ' + (filtros.length ? filtros.join('  ·  ') : 'nenhum (todas as ações e eventos)')), cw);
  const bs = porBairroEv(lista);
  if (bs.length) l.push(...doc.splitTextToSize(pdfSafe('Por bairro: ' + bs.map(b => `${b.sem ? 'sem bairro' : b.bairro} ${b.lista.length}`).join('  ·  ')), cw));
  doc.text(l, mx, y + 2.6); y += l.length * 3.3 + 1.8;
  y = drawSituacao(doc, mx, y, cw, fraseEv(r, now), !r.total ? 'calm' : r.hoje ? 'focus' : 'done');
  // Acompanhamento por bairro (Ricardo, 23/12/2026): uma tabela por bairro ou distrito (fora de Sertânia, a cidade).
  porBairroEv(lista).forEach(b => {
    const pend = b.lista.some(x => situacaoEv(x, now).s !== 'passado');
    y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `${b.sem ? 'Sem bairro informado' : 'Bairro: ' + b.bairro} (${b.lista.length})`, tom: b.sem ? 'pend' : pend ? 'calm' : 'done', cols: COLS, rows: ordenarEv(b.lista, now).map(x => linha(x, now)), novaFolha: faixa}) + 3;
  });
  window.pdfRodape?.todas(doc, {h: footer, cor: [157, 23, 77], secretaria: 'Secretaria da Mulher'});
  doc.save(arquivo(opts.nome || 'ACOES-E-EVENTOS-MULHER-PE') + '-' + new Date(now).toISOString().slice(0, 10) + '.pdf');
  toast('📄 PDF das ações e eventos gerado!', 'success');
}
