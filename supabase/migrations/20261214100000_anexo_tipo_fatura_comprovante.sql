-- 📄 Fatura × 🧾 Comprovante de pagamento nos anexos das contas (pedido do Ricardo, 14/12/2026):
-- "comprovante de pagamento é uma coisa e fatura é outra então deve existir mais de um tipo de anexo ... e se caso
-- alguma fatura for somente um tipo de relatório onde o pagamento já foi feito eu coloco ela dentro de comprovante".
--
-- O tipo fica na LIGAÇÃO (anexo_links), não no arquivo: o mesmo PDF pode ser fatura de uma conta e comprovante de outra.
-- Só as contas usam tipo; itens e subitens continuam com tipo vazio.
-- Quem grava sem dizer o tipo (bot do Telegram, rotina dos e-mails da Micheline, telas antigas) recebe o tipo pelo nome
-- do arquivo: "Relação de empenhos pagos", comprovante, recibo, pagamento, transferência, PIX → comprovante; o resto → fatura.

ALTER TABLE public.anexo_links ADD COLUMN IF NOT EXISTS tipo text;
ALTER TABLE public.anexo_links DROP CONSTRAINT IF EXISTS anexo_links_tipo_ok;
ALTER TABLE public.anexo_links ADD CONSTRAINT anexo_links_tipo_ok
  CHECK (tipo IS NULL OR (entidade = 'conta' AND tipo IN ('fatura','comprovante')));

CREATE OR REPLACE FUNCTION public.anexo_tipo_pelo_nome(p_nome text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN lower(translate(coalesce(p_nome,''), 'ÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç', 'AAAAEEIOOOUCaaaaeeiooouc'))
              ~ '(empenhos? pagos?|comprovante|recibo|pagamento|transferencia|\mpix\M|\mted\M|quitad|\mpago\M|\mpaga\M)'
         THEN 'comprovante' ELSE 'fatura' END
$$;
GRANT EXECUTE ON FUNCTION public.anexo_tipo_pelo_nome(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.anexo_links_tipo_padrao()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF NEW.entidade <> 'conta' THEN NEW.tipo := NULL; RETURN NEW; END IF;
  IF NEW.tipo IS NULL THEN
    IF TG_OP = 'UPDATE' AND OLD.tipo IS NOT NULL THEN NEW.tipo := OLD.tipo; -- upsert sem tipo não apaga a escolha
    ELSE NEW.tipo := public.anexo_tipo_pelo_nome((SELECT a.nome FROM public.anexos a WHERE a.id = NEW.anexo_id));
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS anexo_links_tipo_padrao ON public.anexo_links;
CREATE TRIGGER anexo_links_tipo_padrao BEFORE INSERT OR UPDATE ON public.anexo_links
  FOR EACH ROW EXECUTE FUNCTION public.anexo_links_tipo_padrao();

-- o que já existe: relações de empenhos pagos → comprovante; faturas SISAR e o resto → fatura
UPDATE public.anexo_links l SET tipo = public.anexo_tipo_pelo_nome(a.nome)
  FROM public.anexos a WHERE a.id = l.anexo_id AND l.entidade = 'conta' AND l.tipo IS NULL;
