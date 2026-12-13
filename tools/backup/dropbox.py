#!/usr/bin/env python3
"""Envio, download e limpeza das cópias de segurança no Dropbox (só biblioteca padrão).

Usa um app do Dropbox do tipo "App folder": tudo fica em /Aplicativos/<nome do app>/.
Segredos (variáveis de ambiente): DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN.

  dropbox.py upload <arquivo local> <caminho no Dropbox>
  dropbox.py download <caminho no Dropbox> <arquivo local>
  dropbox.py list                    # pastas de backup (AAAA-MM-DD), da mais nova à mais velha
  dropbox.py prune <quantas manter>  # move as pastas mais velhas para "Arquivos excluídos" (recuperáveis por 30 dias)

Nunca imprime tokens nem conteúdo dos arquivos.
"""
import base64, json, os, re, sys, urllib.error, urllib.parse, urllib.request

API = "https://api.dropboxapi.com/2"
CONTENT = "https://content.dropboxapi.com/2"
CHUNK = 64 * 1024 * 1024
FOLDER_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_token = None


def access_token():
    global _token
    if _token:
        return _token
    key, secret, refresh = (os.environ.get(k, "").strip() for k in
                            ("DROPBOX_APP_KEY", "DROPBOX_APP_SECRET", "DROPBOX_REFRESH_TOKEN"))
    if not (key and secret and refresh):
        sys.exit("Faltam DROPBOX_APP_KEY, DROPBOX_APP_SECRET ou DROPBOX_REFRESH_TOKEN.")
    body = urllib.parse.urlencode({"grant_type": "refresh_token", "refresh_token": refresh}).encode()
    req = urllib.request.Request("https://api.dropboxapi.com/oauth2/token", data=body)
    req.add_header("Authorization", "Basic " + base64.b64encode(f"{key}:{secret}".encode()).decode())
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            _token = json.load(r)["access_token"]
    except urllib.error.HTTPError as e:
        sys.exit(f"Dropbox recusou as chaves (HTTP {e.code}). Confira os 3 segredos do Dropbox no GitHub.")
    return _token


def call(url, payload=None, data=None, arg=None, raw=False):
    req = urllib.request.Request(url, data=data if data is not None else
                                 (json.dumps(payload).encode() if payload is not None else None))
    req.add_header("Authorization", "Bearer " + access_token())
    if arg is not None:
        req.add_header("Dropbox-API-Arg", json.dumps(arg, ensure_ascii=True))
        # upload: bytes; download (corpo vazio): o Dropbox pede text/plain ou nada
        req.add_header("Content-Type", "application/octet-stream" if data else "text/plain")
    elif payload is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            return r if raw else (json.load(r) if r.length != 0 else {})
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:300]
        sys.exit(f"Erro do Dropbox (HTTP {e.code}) em {url.rsplit('/', 2)[-2:]}: {detail}")


def upload(local, remote):
    size = os.path.getsize(local)
    commit = {"path": remote, "mode": "overwrite", "autorename": False, "mute": True}
    with open(local, "rb") as f:
        if size <= CHUNK:
            res = call(CONTENT + "/files/upload", data=f.read(), arg=commit)
        else:
            sid = call(CONTENT + "/files/upload_session/start", data=f.read(CHUNK), arg={})["session_id"]
            while True:
                chunk = f.read(CHUNK)
                offset = f.tell() - len(chunk)
                if f.tell() >= size:
                    res = call(CONTENT + "/files/upload_session/finish", data=chunk,
                               arg={"cursor": {"session_id": sid, "offset": offset}, "commit": commit})
                    break
                call(CONTENT + "/files/upload_session/append_v2", data=chunk,
                     arg={"cursor": {"session_id": sid, "offset": offset}})
    if res.get("size") != size:
        sys.exit(f"Tamanho no Dropbox ({res.get('size')}) diferente do local ({size}) para {remote}.")
    print(f"enviado {remote} ({size} bytes)")


def download(remote, local):
    r = call(CONTENT + "/files/download", data=b"", arg={"path": remote}, raw=True)
    with open(local, "wb") as f:
        while True:
            b = r.read(1024 * 1024)
            if not b:
                break
            f.write(b)
    print(f"baixado {remote} ({os.path.getsize(local)} bytes)")


def backup_folders():
    res = call(API + "/files/list_folder", {"path": "", "recursive": False})
    entries = list(res.get("entries", []))
    while res.get("has_more"):
        res = call(API + "/files/list_folder/continue", {"cursor": res["cursor"]})
        entries += res.get("entries", [])
    names = [e["name"] for e in entries if e.get(".tag") == "folder" and FOLDER_RE.match(e["name"])]
    return sorted(names, reverse=True)


def prune(keep):
    folders = backup_folders()
    old = folders[keep:]
    for name in old:
        call(API + "/files/delete_v2", {"path": "/" + name})
        print(f"cópia antiga movida para Arquivos excluídos: /{name}")
    print(f"{min(len(folders), keep)} cópia(s) mantida(s); {len(old)} antiga(s) retirada(s).")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["upload"] and len(a) == 3:
        upload(a[1], a[2])
    elif a[:1] == ["download"] and len(a) == 3:
        download(a[1], a[2])
    elif a == ["list"]:
        print("\n".join(backup_folders()))
    elif a[:1] == ["prune"] and len(a) == 2 and a[1].isdigit() and int(a[1]) >= 1:
        prune(int(a[1]))
    else:
        sys.exit(__doc__)
