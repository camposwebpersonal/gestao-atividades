const CACHE_NAME = 'gestao-pms-v337';
// assets-hash: 242cb0c4146c (gerado por tools/stamp-versions.mjs — não editar)
const STATIC_ASSETS = [
  'index.html',
  'login.html',
  'system/index.html',
  'system/cartao.html',
  'system/pagar.html',
  'system/mais.html',
  'system/app.css',
  'system/app.js',
  'sys88/index.html',
  'sys88/cpf.html',
  'sys88/dividas.html',
  'sys88/servicos.html',
  'sys88/app.css',
  'sys88/score.css',
  'testsys/index.html',
  'testsys/fatura.html',
  'testsys/compra.html',
  'testsys/style.css',
  'testsys/app.js',
  'testsys/logo.svg',
  'js/usuario-login.js',
  'js/atendimento-meta.js',
  'js/atendimento-fluxo.js',
  'js/autoria.js',
  'js/offline-store.js',
  'js/image-storage.js',
  'supabase_compat.js',
  'js/search-engine.js',
  'js/bulk-drafts-core.js',
  'js/bulk-entry-core.js',
  'js/bulk-entry.js',
  'js/completed-archive.js',
  'js/custom-fields.js',
  'js/record-context.js',
  'js/access-scope.js',
  'js/supabase-status.js',
  'js/demand-report.js',
  'js/demand-pdf.js',
  'js/pdf-records.js',
  'js/record-fields.js',
  'js/report-options.js',
  'js/modal-context.js',
  'js/whatsapp-avisos.js',
  'js/telegram-vincular.js',
  'js/pdf-picker.js',
  'js/report-filters.js',
  'js/report-agrupado.js',
  'js/pdf-tabela.js',
  'css/completed-details.css',
  'css/whatsapp-avisos.css',
  'css/record-fields.css',
  'exames.html',
  'manifest.json',
  'bcc_data_junho_2026.json',
  'img/logo_sertania-header.webp',
  'img/logo_sertania-icon-192.png',
  'img/logo_sertania-icon-512.png',
  'js/modulos.js',
  'js/camera-capture.js',
  'js/camera-capture-core.js',
  'js/smart-camera.js',
  'js/geolocation.js',
  'js/google-location.js',
  'js/multi-nest.js',
  'js/defesa-civil-questionarios.js',
  'js/pipa-refill.js',
  'js/pipa-necessidades.js',
  'js/search-results.js',
  'js/nav-trail.js',
  'js/group-extras.js',
  'js/search-reveal.js',
  'js/group-picker.js',
  'js/mass-select.js',
  'css/mass-select.css',
  'css/completed-compact.css',
  'js/controle-multas.js',
  'css/controle-multas.css',
  'js/controle-leite.js',
  'js/field-labels.js',
  'js/date-br.js',
  'css/date-br.css',
  'css/contas-neuro.css',
  'css/contas-facil.css',
  'css/site-facil.css',
  'css/ajuda-robo.css',
  'css/neuro-groups.css',
  'css/controle-leite.css',
  'js/pdf-layout.js',
  'css/pdf-layout.css',
  'css/pdf-opts.css',
  'js/cadastro-links.js',
  'js/contas-relatorio.js',
  'js/contas-pdf-neuro.js',
  'js/link-conferencia.js',
  'js/secretaria-mulher.js',
  'js/mulher-home.js',
  'css/mulher-home.css',
  'js/universo.js',
  'css/universo.css',
  'js/blocos.js',
  'js/image-viewer.js',
  'css/image-viewer.css',
  'css/bulk-compact.css',
  'js/vendor/qrcode.js',
  'css/secretaria-mulher.css',
  'css/contas-relatorio.css',
  'css/group-picker.css',
  'css/group-extras.css',
  'js/mail-settings.js',
  'js/pwned-check.js',
  'css/nav-trail.css',
  'css/quantitativo.css',
  'js/water-points.js',
  'js/demandas-secretarias.js',
  'js/demandas-model.js',
  'css/demandas-secretarias.css',
  'css/demandas-premium.css',
  'css/prefeitura-shell.css',
  'css/module-groups.css',
  'css/access-permissions.css',
  'css/supabase-status.css',
  'css/global-search-premium.css',
  'css/water-points.css',
  'css/layout-safety.css',
  'css/defesa-civil-questionarios.css',
  'css/multi-nest.css',
  'css/contrast-guard.css',
  'css/bulk-archive.css',
  'css/trash.css',
  'css/custom-fields.css',
  'css/controle-licitacoes.css',
  'css/record-density.css',
  'css/header-density.css',
  'css/camera-capture.css',
  'css/smart-camera.css',
  'css/productivity-redesign.css',
  'css/geolocation.css',
  'css/pipa-refill.css',
  'css/pipa-necessidades.css',
  'js/perfuracao-pocos.js',
  'js/ordenacao-visual.js',
  'js/controle-contas.js',
  'js/contas-facil.js',
  'js/site-facil.js',
  'js/ajuda-robo.js',
  'js/controle-distribuicao.js',
  'js/controle-estoque.js',
  'js/controle-extintores.js',
  'js/controle-licitacoes.js',
  'js/requisicoes-pdf.json',
  'js/requisicoes-licitacao.json',
  'js/requisicoes-contratos.json',
  'https://esm.sh/@supabase/supabase-js@2.49.0?bundle',
  'https://esm.sh/node/buffer.mjs',
  'https://esm.sh/@supabase/supabase-js@2.49.0/es2022/supabase-js.bundle.mjs',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      for(const url of STATIC_ASSETS){
        try{
          await cache.add(url);
        }catch(err){
          console.warn('[SW] Falha ao cachear:',url,err);
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames =>
      Promise.all(cacheNames.map(name => { if(name !== CACHE_NAME) return caches.delete(name); }))
    )
  );
  self.clients.claim();
});

self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});

// Falha de rede sem cópia em cache: responde com erro descritível em vez de
// deixar o fetch estourar sem diagnóstico.
function offlineResponse(request, err) {
  console.warn('[SW] Sem rede e sem cache para:', request.url, err);
  return new Response('Recurso indisponível offline: ' + request.url, {
    status: 503,
    statusText: 'Offline',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}

function putInCache(request, response) {
  return caches.open(CACHE_NAME)
    .then(cache => cache.put(request, response))
    .catch(err => console.warn('[SW] Falha ao gravar no cache:', request.url, err));
}

self.addEventListener('fetch', event => {
  const {request} = event;
  if(request.method !== 'GET') return;
  const url = new URL(request.url);
  // Consulta de senhas vazadas: sempre direto na rede, nunca em cache.
  if(url.hostname === 'api.pwnedpasswords.com' || url.hostname === 'api.github.com') return;

  // Firebase Firestore/API e Supabase: network-first, sem cache
  if(url.hostname.includes('googleapis.com') || url.hostname.includes('firebase') || url.hostname.includes('supabase.co')){
    event.respondWith(
      fetch(request).then(response => {
        if(response && response.status === 200 && !url.hostname.includes('supabase.co')){
          putInCache(request, response.clone());
        }
        return response;
      }).catch(err => caches.match(request).then(cached => cached || offlineResponse(request, err)))
    );
    return;
  }

  // Dashboard de investimentos: rede primeiro para exibir alterações imediatamente
  if(url.pathname.includes('/investimento-dashboard/') && request.destination === 'document'){
    event.respondWith(
      fetch(request).then(response => {
        if(response && response.status === 200) putInCache(request, response.clone());
        return response;
      }).catch(err => caches.match(request).then(cached => cached || offlineResponse(request, err)))
    );
    return;
  }

  // Imagens atuais e links legados: cache-first para abertura rápida e offline
  if(url.hostname.includes('imgbb.com') || url.hostname.includes('i.ibb.co') || request.destination === 'image'){
    event.respondWith(
      caches.match(request).then(cached => {
        if(cached) return cached;
        return fetch(request).then(response => {
          if(response && response.status === 200){
            putInCache(request, response.clone());
          }
          return response;
        }).catch(err => offlineResponse(request, err));
      })
    );
    return;
  }

  // Interface: rede primeiro para que F5 receba a publicação nova. A espera é
  // curta; sem resposta, a cópia offline aparece imediatamente.
  if(request.mode === 'navigate' || ['document','script','style','worker','manifest'].includes(request.destination)){
    const network=fetch(request,{cache:'no-store'}).then(response=>{if(response&&response.status===200)putInCache(request,response.clone());return response;});
    const cached=()=>caches.match(request).then(response=>response||(request.mode==='navigate'?caches.match('index.html'):null));
    const offlineCached=()=>cached().then(response=>response||caches.match(request,{ignoreSearch:true}));
    const fastFallback=new Promise(resolve=>setTimeout(()=>cached().then(resolve),1400));
    event.respondWith(Promise.race([network,fastFallback]).then(response=>response||network).catch(err=>offlineCached().then(response=>response||offlineResponse(request,err))));
    return;
  }

  // Demais recursos estáticos: cache-first
  event.respondWith(
    caches.match(request).then(response => {
      if(response) return response;
      return fetch(request).then(networkResponse => {
        if(networkResponse && networkResponse.status === 200){
          putInCache(request, networkResponse.clone());
        }
        return networkResponse;
      }).catch(err => {
        if(request.destination === 'document'){
          return caches.match('index.html').then(cached => cached || offlineResponse(request, err));
        }
        return offlineResponse(request, err);
      });
    })
  );
});
