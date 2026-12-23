// 🚐 VEÍCULO DA SECRETARIA DA MULHER · PDF do diário de bordo (pedido do Ricardo, 23/12/2026), com o timbre da Prefeitura
// e os filtros aplicados no topo. O site (js/veiculo-mulher.js) e o PEPE do Telegram (pelo pacote tools/bot-pdf-site.mjs)
// usam este mesmo código. Aqui nada é buscado: os registros chegam prontos e já filtrados pelo acesso de quem pediu.
import {drawCompactHeader, drawSituacao, pdfSafe, safePdf} from './pdf-records.js?v=71d7bd18';
import {tabelaCompacta} from './pdf-tabela.js?v=a899e466';
import {TIPOS_VM, ORDEM_VM, SEM_BAIRRO, bairroVm, chaveBairro, porBairroVm, valVm, listaVm, tipoVm, kmNum, kmRodados, fmtKm, dataVm, dataBrVm, tituloVm, resumoVm, fraseVm} from './veiculo-mulher-dados.js?v=ffc91fae';
export * from './veiculo-mulher-dados.js?v=ffc91fae';

const arquivo = nome => String(nome || 'VEICULO-MULHER').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase();
const kmTxt = r => { const a = kmNum(valVm(r, 'KM inicial')), b = kmNum(valVm(r, 'KM final')); return a == null && b == null ? '' : `${a == null ? '?' : fmtKm(a)} → ${b == null ? '?' : fmtKm(b)}`; };
const COLS = {
  visita: r => ({cols: [{h: 'Data', keep: true}, {h: 'Bairro / distrito', bold: true}, {h: 'Nome', bold: true}, {h: 'Endereço e referência'}, {h: 'Contato'}, {h: 'Quem fez a visita'}, {h: 'Observação situacional', maxLinhas: 8}, {h: 'Encaminhamento', maxLinhas: 8}, {h: 'Próxima visita', keep: true}, {h: 'Motorista'}, {h: 'KM', keep: true}, {h: 'Rodados', keep: true}],
    cells: [dataBrVm(dataVm(r, 'visita')), bairroVm(r) || SEM_BAIRRO, tituloVm(r, 'visita'), [valVm(r, 'Endereço'), valVm(r, 'Ponto de referência') && 'Ref.: ' + valVm(r, 'Ponto de referência')].filter(Boolean).join(' · '), valVm(r, 'Contato telefônico'), listaVm(valVm(r, 'Quem fez a visita')).join(', '), valVm(r, 'Observação situacional'), valVm(r, 'Encaminhamento'), dataBrVm(valVm(r, 'Data da próxima visita')), valVm(r, 'Nome do motorista'), kmTxt(r), kmRodados(r) == null ? '' : fmtKm(kmRodados(r)) + ' km']}),
  viagem: r => ({cols: [{h: 'Data', keep: true}, {h: 'Bairro / distrito', bold: true}, {h: 'Destino', bold: true}, {h: 'Finalidade', maxLinhas: 8}, {h: 'Quem está utilizando'}, {h: 'Motorista'}, {h: 'Contato do motorista'}, {h: 'CNH'}, {h: 'KM', keep: true}, {h: 'Rodados', keep: true}],
    cells: [dataBrVm(dataVm(r, 'viagem')), bairroVm(r) || SEM_BAIRRO, [tituloVm(r, 'viagem'), valVm(r, 'Endereço do destino')].filter(Boolean).join(' · '), [valVm(r, 'Finalidade da viagem'), valVm(r, 'Evento') && 'Evento: ' + valVm(r, 'Evento')].filter(Boolean).join(' · '), valVm(r, 'Quem está utilizando'), valVm(r, 'Nome do motorista'), valVm(r, 'Contato do motorista'), valVm(r, 'CNH do motorista'), kmTxt(r), kmRodados(r) == null ? '' : fmtKm(kmRodados(r)) + ' km']}),
  cedencia: r => ({cols: [{h: 'Data', keep: true}, {h: 'Bairro / distrito', bold: true}, {h: 'Solicitante', bold: true}, {h: 'Local de destino'}, {h: 'Finalidade', maxLinhas: 8}, {h: 'Motorista'}, {h: 'CNH'}, {h: 'KM', keep: true}, {h: 'Rodados', keep: true}],
    cells: [dataBrVm(dataVm(r, 'cedencia')), bairroVm(r) || SEM_BAIRRO, tituloVm(r, 'cedencia'), valVm(r, 'Local de destino'), valVm(r, 'Finalidade'), valVm(r, 'Nome do motorista'), valVm(r, 'CNH do motorista'), kmTxt(r), kmRodados(r) == null ? '' : fmtKm(kmRodados(r)) + ' km']}),
};

/**
 * PDF do diário de bordo, com o timbre da Prefeitura e os filtros aplicados no topo.
 * regs: subitens (com extra_fields; _tipo opcional) · opts: {filtros: ['Tipo: …', 'Período: …', 'Busca: …'], veiculo: 'UHL5J64 · Citroën C3', nome: 'arquivo'}
 */
export async function gerarVeiculoMulherPdf(regs, opts = {}) {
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
    if (logo) { const h = 6.4, w = h * logo.w / logo.h; doc.addImage(logo.d, 'PNG', mx, 1.1, w, h, 'vm-logo', 'FAST'); lx += w + 2.5; }
    fonte(7.4, true, [46, 16, 101]); doc.text(pdfSafe('PREFEITURA MUNICIPAL DE SERTÂNIA  ·  SECRETARIA DA MULHER  ·  VEÍCULO'), lx, 5.6);
    fonte(6.8, false, [84, 84, 110]); doc.text('Emitido em ' + emitido, W - mx, 5.6, {align: 'right'});
  };
  faixa();
  const lista = regs.map(r => ({...r, _tipo: r._tipo || tipoVm(r)})).filter(r => TIPOS_VM[r._tipo]);
  const r = resumoVm(lista);
  let y = drawCompactHeader(doc, mx, topo, cw, 'VEÍCULO DA SECRETARIA DA MULHER · DIÁRIO DE BORDO', [
    {value: r.visita, label: r.visita === 1 ? 'visita' : 'visitas', color: [76, 29, 149]},
    {value: r.viagem, label: r.viagem === 1 ? 'viagem' : 'viagens', color: [12, 74, 128]},
    {value: r.cedencia, label: r.cedencia === 1 ? 'cedência' : 'cedências', color: [8, 81, 71]},
    {value: fmtKm(r.km) || '0', label: 'km rodados', color: [122, 72, 0]},
  ]) - 0.6;
  const filtros = (opts.filtros || []).filter(Boolean);
  const sub = ['Filtros aplicados: ' + (filtros.length ? filtros.join('  ·  ') : 'nenhum (todas as saídas)'), opts.veiculo && 'Veículo: ' + opts.veiculo].filter(Boolean);
  fonte(7.6, true, [59, 7, 100]); const l = sub.flatMap(t => doc.splitTextToSize(pdfSafe(t), cw)); doc.text(l, mx, y + 2.6); y += l.length * 3.3 + 1.8;
  if (lista.some(x => TIPOS_VM[x._tipo].sigilo)) { fonte(7, true, [153, 27, 27]); doc.text(pdfSafe('DOCUMENTO SIGILOSO · as visitas domiciliares trazem dados das mulheres atendidas · uso restrito da Secretaria da Mulher'), mx, y + 2.2); y += 4.4; }
  y = drawSituacao(doc, mx, y, cw, fraseVm(r), !r.total ? 'calm' : r.semKm ? 'focus' : 'done');
  // acompanhamento por bairro ou distrito (Ricardo, 23/12/2026): resumo no topo e cada tabela separada por bairro
  const bairros = porBairroVm(lista);
  if (bairros.length) y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `Por bairro ou distrito (${bairros.filter(b => b.chave).length})`, tom: 'calm',
    cols: [{h: 'Bairro / distrito', bold: true}, {h: 'Saídas', keep: true}, {h: 'Visitas', keep: true}, {h: 'Viagens', keep: true}, {h: 'Cedências', keep: true}, {h: 'KM rodados', keep: true}],
    rows: [...bairros.map(b => ({tom: b.chave ? 'done' : 'pend', cells: [b.bairro, String(b.total), String(b.visita), String(b.viagem), String(b.cedencia), fmtKm(b.km) || '0']})),
      {tom: 'calm', cells: ['Total', String(r.total), String(r.visita), String(r.viagem), String(r.cedencia), fmtKm(r.km) || '0']}], novaFolha: faixa}) + 3;
  ORDEM_VM.forEach(t => {
    const ordemB = new Map(bairros.map((b, i) => [b.chave, i]));
    const meus = lista.filter(x => x._tipo === t).sort((a, b) => (ordemB.get(chaveBairro(bairroVm(a))) ?? 99) - (ordemB.get(chaveBairro(bairroVm(b))) ?? 99) || dataVm(a, t).localeCompare(dataVm(b, t)) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
    if (!meus.length) return;
    const km = meus.reduce((s, x) => s + (kmRodados(x) || 0), 0);
    const um = COLS[t](meus[0]);
    y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `${TIPOS_VM[t].nome} (${meus.length}) · ${fmtKm(km)} km rodados`, tom: 'calm',
      cols: um.cols, rows: meus.map(x => ({tom: kmRodados(x) == null ? 'pend' : 'done', cells: COLS[t](x).cells.map(c => c == null ? '' : String(c))})), novaFolha: faixa}) + 3;
  });
  window.pdfRodape?.todas(doc, {h: footer, cor: [76, 29, 149], secretaria: 'Secretaria da Mulher'});
  doc.save(arquivo(opts.nome || 'VEICULO-SECRETARIA-DA-MULHER') + '-' + new Date().toISOString().slice(0, 10) + '.pdf');
  toast('📄 PDF do diário de bordo gerado!', 'success');
}
