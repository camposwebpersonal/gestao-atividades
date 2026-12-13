-- 📎 ANEXOS (PDF ou imagem) em QUALQUER lançamento do site (pedido do Ricardo, 13/12/2026, 09:40):
-- "em qualquer lançamento do site que as imagens ou PDF anexados fiquem armazenados em um lugar para que possam
-- ser abertos imediatamente… e lá no bot do telegram o usuário vai receber essa imagem ou PDF".
--
-- Substitui o par conta_arquivos/conta_arquivo_links (criado 1 hora antes, só para contas, ainda VAZIO e sem uso
-- no site) por um modelo único para todo o site:
--   • public.anexos       → cada arquivo UMA vez (bucket privado `anexos`, pasta <atividade_id>/AAAA/MM/<uuid>.<ext>),
--                           reconhecido pelo sha256 dentro do espaço (mesmo arquivo enviado de novo = reaproveitado).
--   • public.anexo_links  → liga o arquivo a quantos lançamentos quiser: (entidade, entidade_id[, pagina]).
--                           entidade = 'conta' | 'item' | 'subitem'  (tabelas contas, items, subitems).
--                           Fatura agrupada com 10 contas = 1 arquivo + 10 ligações.
-- Quem vê/grava = quem vê/grava o espaço (atividade) do lançamento: pms_my_group_ids(), igual a contas/items/subitems.
-- O site e o bot abrem por LINK ASSINADO que expira em minutos (storage.createSignedUrl). Nada é público.

CREATE TABLE IF NOT EXISTS public.anexos (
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
  CONSTRAINT anexos_path_na_pasta CHECK (split_part(path, '/', 1) = atividade_id),
  CONSTRAINT anexos_mime_ok CHECK (mime IN ('application/pdf','image/jpeg','image/png','image/webp')),
  CONSTRAINT anexos_hash_unico UNIQUE (atividade_id, sha256)
);

CREATE TABLE IF NOT EXISTS public.anexo_links (
  entidade text NOT NULL CHECK (entidade IN ('conta','item','subitem')),
  entidade_id text NOT NULL,
  anexo_id uuid NOT NULL REFERENCES public.anexos(id) ON DELETE CASCADE,
  pagina integer CHECK (pagina IS NULL OR pagina > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  created_by_name text,
  PRIMARY KEY (entidade, entidade_id, anexo_id)
);
-- Sem chave estrangeira para o lançamento de propósito: excluído vai para a lixeira e, se voltar, volta com o anexo.
CREATE INDEX IF NOT EXISTS anexo_links_anexo_idx ON public.anexo_links (anexo_id);

-- Espaço (atividade) do lançamento, lido com a segurança de quem pergunta (SECURITY INVOKER).
CREATE OR REPLACE FUNCTION public.anexo_espaco_do_lancamento(p_entidade text, p_id text)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT CASE p_entidade
    WHEN 'conta'   THEN (SELECT c.atividade_id FROM public.contas c WHERE c.id = p_id)
    WHEN 'item'    THEN (SELECT i.atividade_id FROM public.items i WHERE i.id = p_id)
    WHEN 'subitem' THEN (SELECT s.atividade_id FROM public.subitems s WHERE s.id = p_id)
  END
$$;
REVOKE ALL ON FUNCTION public.anexo_espaco_do_lancamento(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.anexo_espaco_do_lancamento(text, text) TO authenticated, service_role;

ALTER TABLE public.anexos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anexo_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS anexos_logados ON public.anexos;
CREATE POLICY anexos_logados ON public.anexos
  FOR ALL TO authenticated
  USING (atividade_id = ANY ((SELECT public.pms_my_group_ids())::text[]))
  WITH CHECK (atividade_id = ANY ((SELECT public.pms_my_group_ids())::text[]));

DROP POLICY IF EXISTS anexo_links_logados ON public.anexo_links;
CREATE POLICY anexo_links_logados ON public.anexo_links
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.anexos a
                 WHERE a.id = anexo_id
                   AND a.atividade_id = ANY ((SELECT public.pms_my_group_ids())::text[])))
  WITH CHECK (EXISTS (SELECT 1 FROM public.anexos a
                      WHERE a.id = anexo_id
                        AND a.atividade_id = ANY ((SELECT public.pms_my_group_ids())::text[])
                        AND a.atividade_id = public.anexo_espaco_do_lancamento(entidade, entidade_id)));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.anexos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.anexo_links TO authenticated;
REVOKE ALL ON public.anexos FROM anon;
REVOKE ALL ON public.anexo_links FROM anon;

-- Bucket privado único para os anexos do site
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('anexos', 'anexos', false, 10485760, ARRAY['application/pdf','image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS anexos_ler ON storage.objects;
CREATE POLICY anexos_ler ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'anexos'
         AND (storage.foldername(name))[1] = ANY ((SELECT public.pms_my_group_ids())::text[]));

DROP POLICY IF EXISTS anexos_enviar ON storage.objects;
CREATE POLICY anexos_enviar ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'anexos'
              AND (storage.foldername(name))[1] = ANY ((SELECT public.pms_my_group_ids())::text[])
              AND lower(storage.extension(name)) = ANY (ARRAY['pdf','jpg','jpeg','png','webp']));

DROP POLICY IF EXISTS anexos_apagar ON storage.objects;
CREATE POLICY anexos_apagar ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'anexos'
         AND (storage.foldername(name))[1] = ANY ((SELECT public.pms_my_group_ids())::text[]));

-- Retira o modelo só-de-contas criado antes (vazio: nenhum arquivo foi enviado nem ligado).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.conta_arquivo_links) OR EXISTS (SELECT 1 FROM public.conta_arquivos) THEN
    RAISE EXCEPTION 'conta_arquivos não está vazio: migre os dados antes de remover';
  END IF;
END $$;
DROP POLICY IF EXISTS contas_comprovantes_ler ON storage.objects;
DROP POLICY IF EXISTS contas_comprovantes_enviar ON storage.objects;
DROP POLICY IF EXISTS contas_comprovantes_apagar ON storage.objects;
DROP TABLE IF EXISTS public.conta_arquivo_links;
DROP TABLE IF EXISTS public.conta_arquivos;
