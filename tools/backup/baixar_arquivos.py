#!/usr/bin/env python3
"""Baixa as fotos e arquivos do Supabase Storage para o backup.

  baixar_arquivos.py publicos <ref do projeto> <lista.tsv> <pasta de destino>
      lista.tsv: bucket<TAB>nome (buckets públicos, vinda de storage.objects)
  baixar_arquivos.py privados <resposta.json> <pasta de destino>
      resposta.json: {"arquivos":[{"bucket","name","url"}]} da Edge Function backup-arquivos
      (links assinados de curta duração para os buckets privados, ex.: anexos)

Grava em <destino>/<bucket>/<nome>. Não imprime nomes nem links (o log do GitHub é público).
Se algum arquivo falhar, avisa no log e o resto do backup segue.
"""
import json, os, sys, time, urllib.error, urllib.parse, urllib.request


def baixar(itens, dest):
    ok = fail = 0
    for bucket, name, url in itens:
        if not url or not name or name.startswith("/") or ".." in name.split("/") or "/" in bucket:
            fail += 1
            continue
        out = os.path.join(dest, bucket, name)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        for attempt in range(3):
            try:
                with urllib.request.urlopen(url, timeout=120) as r, open(out, "wb") as w:
                    while True:
                        b = r.read(1024 * 1024)
                        if not b:
                            break
                        w.write(b)
                ok += 1
                break
            except (urllib.error.URLError, TimeoutError, ConnectionError):
                if attempt == 2:
                    fail += 1
                else:
                    time.sleep(3)
    print(f"arquivos baixados: {ok}; falharam: {fail}")
    if fail:
        print(f"::warning::{fail} arquivo(s) do Storage não puderam ser baixados; o resto do backup segue.")


def publicos(ref, lista, dest):
    base = f"https://{ref}.supabase.co/storage/v1/object/public/"
    itens = []
    with open(lista, encoding="utf-8") as f:
        for l in f:
            if l.strip():
                bucket, name = l.rstrip("\n").split("\t", 1)
                itens.append((bucket, name, base + urllib.parse.quote(bucket) + "/" + urllib.parse.quote(name)))
    baixar(itens, dest)


def privados(resposta, dest):
    with open(resposta, encoding="utf-8") as f:
        data = json.load(f)
    if "arquivos" not in data:
        sys.exit("::error::A função backup-arquivos não devolveu a lista de arquivos.")
    baixar([(a.get("bucket", ""), a.get("name", ""), a.get("url")) for a in data["arquivos"]], dest)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["publicos"] and len(a) == 4:
        publicos(*a[1:])
    elif a[:1] == ["privados"] and len(a) == 3:
        privados(*a[1:])
    else:
        sys.exit(__doc__)
