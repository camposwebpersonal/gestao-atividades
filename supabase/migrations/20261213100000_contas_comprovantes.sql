-- Comprovante (PDF ou imagem) em cada conta do Controle de Contas (pedido do Ricardo, 13/12/2026).
-- Só ACRESCENTA: um bucket privado, duas tabelas novas e políticas. Nada existente é alterado.
--
-- Ideia: cada arquivo é guardado UMA vez (conta_arquivos, identificado pelo sha256 dentro do espaço) e
-- ligado a quantas contas quiser (conta_arquivo_links). Uma fatura agrupada com 10 locais = 1 arquivo e
-- 10 ligações, sem repetir bytes. A ligação pode guardar a página onde aquela conta aparece no PDF.
-- Quem pode ver/gravar = quem pode ver/gravar as contas daquele espaço (pms_my_group_ids(), a mesma regra
-- da tabela contas). O arquivo fica no bucket PRIVADO contas-comprovantes, na pasta <atividade_id>/…,
-- e o site abre por link assinado que expira em poucos minutos.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('contas-comprovantes', 'contas-comprovantes', false, 10485760,
        ARRAY['application/pdf','image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.conta_arquivos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  atividade_id text NOT NULL,
  path text NOT NULL UNIQUE,
  nome text NOT NULL DEFAULT '',
  mime text NOT NULL DEFAULT '',
  tamanho integer NOT NULL DEFAULT 0,
  sha256 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  created_by_name text,
  CONSTRAINT conta_arquivos_path_na_pasta CHECK (split_part(path, '/', 1) = atividade_id),
  CONSTRAINT conta_arquivos_hash_unico UNIQUE (atividade_id, sha256)
);

CREATE TABLE IF NOT EXISTS public.conta_arquivo_links (
  conta_id text NOT NULL,
  arquivo_id uuid NOT NULL REFERENCES public.conta_arquivos(id) ON DELETE CASCADE,
  pagina integer CHECK (pagina IS NULL OR pagina > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  created_by_name text,
  PRIMARY KEY (conta_id, arquivo_id)
);
-- Sem chave estrangeira para contas de propósito: conta excluída vai para a lixeira e, se voltar,
-- volta com o comprovante.
CREATE INDEX IF NOT EXISTS conta_arquivo_links_arquivo_idx ON public.conta_arquivo_links (arquivo_id);

ALTER TABLE public.conta_arquivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conta_arquivo_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS conta_arquivos_logados ON public.conta_arquivos;
CREATE POLICY conta_arquivos_logados ON public.conta_arquivos
  FOR ALL TO authenticated
  USING (atividade_id = ANY ((SELECT public.pms_my_group_ids())::text[]))
  WITH CHECK (atividade_id = ANY ((SELECT public.pms_my_group_ids())::text[]));

DROP POLICY IF EXISTS conta_arquivo_links_logados ON public.conta_arquivo_links;
CREATE POLICY conta_arquivo_links_logados ON public.conta_arquivo_links
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.conta_arquivos a
                 WHERE a.id = arquivo_id
                   AND a.atividade_id = ANY ((SELECT public.pms_my_group_ids())::text[])))
  WITH CHECK (EXISTS (SELECT 1 FROM public.conta_arquivos a
                      JOIN public.contas c ON c.id = conta_id AND c.atividade_id = a.atividade_id
                      WHERE a.id = arquivo_id
                        AND a.atividade_id = ANY ((SELECT public.pms_my_group_ids())::text[])));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conta_arquivos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conta_arquivo_links TO authenticated;
REVOKE ALL ON public.conta_arquivos FROM anon;
REVOKE ALL ON public.conta_arquivo_links FROM anon;

-- Arquivos no bucket privado: a 1ª pasta é o espaço (atividade) da conta.
DROP POLICY IF EXISTS contas_comprovantes_ler ON storage.objects;
CREATE POLICY contas_comprovantes_ler ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'contas-comprovantes'
         AND (storage.foldername(name))[1] = ANY ((SELECT public.pms_my_group_ids())::text[]));

DROP POLICY IF EXISTS contas_comprovantes_enviar ON storage.objects;
CREATE POLICY contas_comprovantes_enviar ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'contas-comprovantes'
              AND (storage.foldername(name))[1] = ANY ((SELECT public.pms_my_group_ids())::text[])
              AND lower(storage.extension(name)) = ANY (ARRAY['pdf','jpg','jpeg','png','webp']));

DROP POLICY IF EXISTS contas_comprovantes_apagar ON storage.objects;
CREATE POLICY contas_comprovantes_apagar ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'contas-comprovantes'
         AND (storage.foldername(name))[1] = ANY ((SELECT public.pms_my_group_ids())::text[]));
