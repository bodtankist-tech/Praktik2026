"""Запуск дашборду навчального архіву однією командою:

    python start.py            звичайний запуск
    python start.py --sqlite   без PostgreSQL (вбудована SQLite)
    python start.py --reset    повернути тестові дані до початкових

Скрипт сам встановлює бібліотеки, обирає базу (PostgreSQL, а якщо його
немає або пароль невідомий — SQLite), створює й заповнює її з
sql/archive_db.sql, запускає сервер і відкриває браузер.
"""
import getpass
import importlib
import os
import site
import socket
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

# Кирилиця у print не повинна валити програму, якщо вивід іде у файл/канал
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(errors="replace")
    except Exception:
        pass

ROOT = Path(__file__).resolve().parent
SQL_SCRIPT = ROOT / "sql" / "archive_db.sql"
SQLITE_FILE = ROOT / "app" / "archive.db"
ARGS = set(sys.argv[1:])


def say(text):
    print(text, flush=True)


def can_import(*modules):
    return subprocess.run(
        [sys.executable, "-c", "import " + ", ".join(modules)],
        capture_output=True,
    ).returncode == 0


def pip_install(*packages):
    say(f"     Встановлення {', '.join(packages)}...")
    subprocess.run([sys.executable, "-m", "pip", "install", "-q",
                    "--disable-pip-version-check", "--no-warn-script-location",
                    *packages])
    # щоб щойно встановлене (зокрема в папку користувача) імпортувалося одразу
    site.addsitedir(site.getusersitepackages())
    importlib.invalidate_caches()


def port_open(port, host="127.0.0.1"):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex((host, port)) == 0


def setup_postgres():
    """Повертає пароль postgres, якщо базу archive_db готово, інакше None."""
    if "--sqlite" in ARGS:
        return None
    try:
        import psycopg2
    except ImportError:
        say("     Драйвер psycopg2 недоступний.")
        return None
    if not port_open(5432):
        say("     PostgreSQL не запущений на цьому комп'ютері.")
        return None

    candidates = [os.getenv("PGPASSWORD"), "postgres"]
    password = None
    for pwd in filter(None, candidates):
        if try_connect(psycopg2, pwd):
            password = pwd
            break
    while password is None:
        pwd = getpass.getpass(
            "     Пароль користувача postgres (символи не відображаються;\n"
            "     Enter без пароля - працювати з SQLite): "
        )
        if not pwd:
            return None
        if try_connect(psycopg2, pwd):
            password = pwd
        else:
            say("     Пароль не підійшов, спробуйте ще раз.")

    conn = psycopg2.connect(host="localhost", user="postgres", password=password,
                            dbname="postgres", connect_timeout=3)
    conn.autocommit = True
    with conn.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_database WHERE datname = 'archive_db'")
        exists = cur.fetchone() is not None
        if not exists:
            cur.execute("CREATE DATABASE archive_db")
    conn.close()

    if not exists or "--reset" in ARGS:
        say("     Заповнюю базу archive_db тестовими даними з sql/archive_db.sql")
        conn = psycopg2.connect(host="localhost", user="postgres", password=password,
                                dbname="archive_db", client_encoding="UTF8")
        with conn, conn.cursor() as cur:
            cur.execute(SQL_SCRIPT.read_text(encoding="utf-8"))
        conn.close()
    else:
        say("     База archive_db вже існує (почати з нуля: python start.py --reset)")
    return password


def try_connect(psycopg2, password):
    try:
        psycopg2.connect(host="localhost", user="postgres", password=password,
                         dbname="postgres", connect_timeout=3).close()
        return True
    except psycopg2.OperationalError:
        return False


def free_port(start=8000):
    for port in range(start, start + 20):
        if not port_open(port):
            return port
    sys.exit("Немає вільного порту 8000-8019.")


def main():
    say("=" * 60)
    say("  Дашборд навчального архіву (варіант 8)")
    say("=" * 60)
    say(f"[1/4] Python {sys.version.split()[0]}: {sys.executable}")
    if sys.version_info < (3, 8):
        sys.exit("Потрібен Python 3.8 або новіший.")

    say("[2/4] Бібліотеки")
    if not can_import("fastapi", "uvicorn"):
        pip_install("fastapi", "uvicorn")
        if not can_import("fastapi", "uvicorn"):
            sys.exit("Не вдалося встановити fastapi/uvicorn. Перевірте інтернет.")
    if "--sqlite" not in ARGS and not can_import("psycopg2"):
        pip_install("psycopg2-binary")
    say("     fastapi, uvicorn - готово")

    say("[3/4] База даних")
    password = setup_postgres()
    env = dict(os.environ)
    if password is not None:
        env.update(DB_ENGINE="postgres", PGPASSWORD=password,
                   DATABASE_URL="postgresql://postgres@localhost:5432/archive_db")
        say("     Працюю з PostgreSQL (база archive_db)")
    else:
        env["DB_ENGINE"] = "sqlite"
        if "--reset" in ARGS and SQLITE_FILE.exists():
            SQLITE_FILE.unlink()
        say(f"     Працюю з SQLite (файл {SQLITE_FILE.name} створюється з того ж SQL-скрипту)")

    port = free_port()
    url = f"http://127.0.0.1:{port}"
    say(f"[4/4] Сервер: {url}   документація API: {url}/docs")
    say("      Зупинити сервер: Ctrl+C")
    threading.Timer(2.5, webbrowser.open, [url]).start()
    try:
        subprocess.run(
            [sys.executable, "-m", "uvicorn", "main:app", "--port", str(port)],
            cwd=ROOT / "app", env=env,
        )
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
