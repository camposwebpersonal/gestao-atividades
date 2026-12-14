/* PDFs guardados neste aparelho para abrir em outra aba (pdf.html?id=…).
 * Ricardo (14/12/2026): o PDF abre em outra aba, e se o navegador reabrir essa aba depois,
 * o PDF continua lá (antes a aba "blob:" voltava em branco). O arquivo fica no IndexedDB do
 * próprio site, só neste aparelho; guardamos os 30 mais recentes por até 30 dias.
 * Uso: pdfGuardado.guardar(id, blob, nome) · pdfGuardado.ler(id) → {blob, nome, em} | null
 */
(function () {
  'use strict';
  const W = window;
  const BANCO = 'pms-pdfs', LOJA = 'pdfs', MAX = 30, DIAS = 30;
  let aberto = null;

  function banco() {
    if (aberto) return aberto;
    aberto = new Promise((ok, erro) => {
      if (!W.indexedDB) return erro(new Error('sem IndexedDB'));
      const r = W.indexedDB.open(BANCO, 1);
      r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(LOJA)) db.createObjectStore(LOJA, {keyPath: 'id'}).createIndex('em', 'em'); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { aberto = null; erro(r.error); };
    });
    return aberto;
  }
  const pedido = r => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });

  async function guardar(id, blob, nome) {
    const db = await banco();
    const tx = db.transaction(LOJA, 'readwrite');
    await pedido(tx.objectStore(LOJA).put({id: String(id), blob, nome: String(nome || 'relatorio.pdf'), em: Date.now()}));
    limpar().catch(() => {});
    return id;
  }
  async function ler(id) {
    const db = await banco();
    return (await pedido(db.transaction(LOJA).objectStore(LOJA).get(String(id)))) || null;
  }
  /** Tira os antigos: mais de 30 dias, ou além dos 30 mais recentes. */
  async function limpar() {
    const db = await banco();
    const todos = await pedido(db.transaction(LOJA).objectStore(LOJA).getAll());
    const limite = Date.now() - DIAS * 864e5;
    const fora = todos.sort((a, b) => b.em - a.em).filter((x, i) => i >= MAX || x.em < limite);
    if (!fora.length) return;
    const tx = db.transaction(LOJA, 'readwrite');
    fora.forEach(x => tx.objectStore(LOJA).delete(x.id));
  }
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  W.pdfGuardado = {guardar, ler, limpar, novoId};
})();
