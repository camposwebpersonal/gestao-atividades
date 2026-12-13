#!/usr/bin/env python3
"""Baixa as fotos e arquivos dos buckets PÚBLICOS do Supabase Storage.

  baixar_arquivos.py <ref do projeto> <lista.tsv> <pasta de destino>

lista.tsv: bucket<TAB>nome do objeto (uma linha por arquivo), vinda de storage.objects.
Grava em <destino>/<bucket>/<nome>. Não imprime nomes de arquivos (o log do GitHub é público).
"""
import os, sys, time, urllib.error, urllib.parse, urllib.request

def main(ref, lista, dest):
    base = f"https://{ref}.supabase.co/storage/v1/object/public/"
    ok = fail = 0
    with open(lista, encoding="utf-8") as f:
        rows = [l.rstrip("\n").split("\t", 1) for l in f if l.strip()]
    for bucket, name in rows:
        if name.startswith("/") or ".." in name.split("/"):
            fail += 1
            continue
        out = os.path.join(dest, bucket, name)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        url = base + urllib.parse.quote(bucket) + "/" + urllib.parse.quote(name)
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
        print(f"::warning::{fail} arquivo(s) do Storage não puderam ser baixados.")

if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
