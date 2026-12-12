// Liga o Telegram de uma pessoa ao login dela no site (link enviado pelo bot com /vincular).
// O link traz ?telegram=<código de uso único, 15 min>. O código sai da barra de endereço na hora,
// fica só nesta aba (sessionStorage) até a pessoa entrar, e a ligação só acontece depois que ela confirma.
// Depois de ligado, os relatórios do bot seguem exatamente o acesso dessa pessoa no site.
import {supabase} from '../supabase_compat.js?v=7a75381f';

const CHAVE = 'pms-telegram-vincular';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const toast = (m, t = 'info', ms) => window.toast?.(m, t, ms);

function lerCodigo() {
  try {
    const url = new URL(location.href), c = url.searchParams.get('telegram');
    if (c && /^[A-Za-z0-9_-]{16,64}$/.test(c)) sessionStorage.setItem(CHAVE, c);
    if (url.searchParams.has('telegram')) { url.searchParams.delete('telegram'); history.replaceState(history.state, '', url.pathname + url.search + url.hash); }
    return sessionStorage.getItem(CHAVE);
  } catch { return null; }
}

const msgErro = e => String(e?.message || e || '').replace(/^.*?:\s*/, '') || 'Não consegui ligar agora. Peça outro link no bot com /vincular.';

async function confirmar(code) {
  const b = document.getElementById('tgv-ok');
  if (b) { b.disabled = true; b.textContent = 'Ligando…'; }
  const {data, error} = await supabase.rpc('pms_telegram_vincular', {p_code: code, p_confirmar: true});
  sessionStorage.removeItem(CHAVE);
  window.closeModal?.();
  if (error || !data?.ok) return toast(error ? msgErro(error) : 'Não consegui ligar agora. Peça outro link no bot com /vincular.', 'error', 6000);
  toast('✅ Telegram ligado ao seu login. Volte ao bot e peça o relatório.', 'success', 6000);
}

async function iniciar() {
  const code = lerCodigo();
  if (!code) return;
  // Espera o login carregar (quem não está logado vai para a tela de entrar e volta com o código guardado).
  for (let i = 0; i < 120 && !window.S?.user; i++) await new Promise(r => setTimeout(r, 500));
  if (!window.S?.user) return;
  const {data, error} = await supabase.rpc('pms_telegram_vincular', {p_code: code, p_confirmar: false});
  if (error) { sessionStorage.removeItem(CHAVE); return toast(msgErro(error), 'error', 6000); }
  window.__tgVincular = () => confirmar(code);
  window.__tgCancelar = () => { sessionStorage.removeItem(CHAVE); window.closeModal?.(); toast('Tudo certo: nada foi ligado.', 'info'); };
  window.openModal?.('🔐 Ligar o Telegram ao seu login', 'Relatórios pelo bot com o mesmo acesso que você tem aqui.',
    `<p class="tgv-txt">O Telegram de <b>${esc(data?.telegram || 'quem pediu')}</b> vai ficar ligado ao seu login <b>${esc(data?.usuario || '')}</b>.</p>
     <p class="tgv-txt">Depois disso, o bot entrega só os relatórios das áreas que você vê no site. Só confirme se este Telegram é seu.</p>
     <div class="modal-actions"><button type="button" class="users-button" onclick="__tgCancelar()">Agora não</button><button id="tgv-ok" type="button" class="users-button users-button-primary" onclick="__tgVincular()">Ligar meu Telegram</button></div>`);
}

if (typeof window !== 'undefined' && typeof location !== 'undefined') iniciar().catch(e => console.error('telegram-vincular', e));
