#!/usr/bin/env python3
"""Conta as linhas de cada tabela dentro de um data.sql feito com `supabase db dump --use-copy`.

  contagens.py data.sql > contagens.tsv     # esquema.tabela<TAB>linhas

No formato COPY cada linha de dados ocupa uma linha do arquivo (quebras internas viram \\n),
então a contagem é exata para aquele backup.
"""
import re, sys

COPY = re.compile(r'^COPY\s+("?[^"\s.]+"?)\.("?[^"\s(]+"?)\s*(\(.*\))?\s+FROM\s+stdin;\s*$')

def main(path):
    counts, current, n = {}, None, 0
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            if current is None:
                m = COPY.match(line)
                if m:
                    current, n = f"{m.group(1).strip(chr(34))}.{m.group(2).strip(chr(34))}", 0
            elif line.rstrip("\n") == "\\.":
                counts[current] = counts.get(current, 0) + n
                current = None
            else:
                n += 1
    if current is not None:
        sys.exit(f"data.sql incompleto: a tabela {current} não terminou.")
    for t in sorted(counts):
        print(f"{t}\t{counts[t]}")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
