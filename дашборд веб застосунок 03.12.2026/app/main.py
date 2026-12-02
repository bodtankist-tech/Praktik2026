"""Вебзастосунок «Дашборд навчального архіву» (варіант № 08).

Запуск:  uvicorn main:app --reload

База даних:
  * основна — PostgreSQL; адреса задається змінною DATABASE_URL, пароль
    береться зі змінної PGPASSWORD (так у пароля можуть бути будь-які символи);
  * резервна — SQLite (вбудована в Python, нічого встановлювати не треба).
    Вмикається, якщо DB_ENGINE=sqlite або PostgreSQL недоступний.
    Файл app/archive.db створюється автоматично з sql/archive_db.sql.
"""
import os
import sqlite3
import sys
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

# Кирилиця у print не повинна валити програму, якщо вивід іде у файл/канал
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(errors="replace")
    except Exception:
        pass

BASE_DIR = Path(__file__).parent
STATIC_DIR = BASE_DIR / "static"
SQL_SCRIPT = BASE_DIR.parent / "sql" / "archive_db.sql"
SQLITE_FILE = BASE_DIR / "archive.db"

DATABASE_URL = os.getenv(
    "DATABASE_URL", "postgresql://postgres@localhost:5432/archive_db"
)


def pick_engine():
    """Обирає СКБД: PostgreSQL, якщо до нього можна підключитися, інакше SQLite."""
    wanted = os.getenv("DB_ENGINE", "auto").lower()
    if wanted != "sqlite":
        try:
            import psycopg2

            psycopg2.connect(DATABASE_URL, connect_timeout=3).close()
            return "postgres"
        except Exception as exc:  # немає драйвера, служби, бази або пароль хибний
            if wanted == "postgres":
                raise
            print(f"PostgreSQL недоступний ({exc.__class__.__name__}) -> SQLite")
    if not SQLITE_FILE.exists():
        with sqlite3.connect(SQLITE_FILE) as conn:
            conn.executescript(SQL_SCRIPT.read_text(encoding="utf-8"))
    return "sqlite"


ENGINE = pick_engine()
PG = ENGINE == "postgres"
print(f"База даних: {'PostgreSQL' if PG else 'SQLite (' + str(SQLITE_FILE) + ')'}")

# Вирази, які відрізняються в PostgreSQL і SQLite
DT_FMT = ("to_char(d.archived_at, 'DD.MM.YYYY HH24:MI')" if PG
          else "strftime('%d.%m.%Y %H:%M', d.archived_at)")
MONTH = ("to_char(date_trunc('month', archived_at), 'MM.YYYY')" if PG
         else "strftime('%m.%Y', archived_at)")
MONTH_KEY = ("date_trunc('month', archived_at)" if PG
             else "strftime('%Y-%m', archived_at)")
NOW = "NOW()" if PG else "datetime('now', 'localtime')"

app = FastAPI(title="Навчальний архів — API")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


def query(sql, params=None):
    """Виконує SQL-запит і повертає рядки як словники."""
    params = params or []
    if PG:
        import psycopg2
        import psycopg2.extras

        conn = psycopg2.connect(DATABASE_URL)
        try:
            with conn, conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                cur.execute(sql, params)
                return cur.fetchall()
        finally:
            conn.close()
    conn = sqlite3.connect(SQLITE_FILE)
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            rows = conn.execute(sql.replace("%s", "?"), params).fetchall()
            return [dict(r) for r in rows]
    finally:
        conn.close()


class DocIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    size_mb: int = Field(ge=0)
    section_id: int


@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/brandbook")
def brandbook():
    """Брендбук: фірмовий стиль дашборду."""
    return FileResponse(STATIC_DIR / "brandbook.html")


@app.get("/api/summary")
def summary():
    """Ключові показники для карток дашборду."""
    return query(
        """
        SELECT COUNT(*)                                          AS total_docs,
               COALESCE(SUM(size_mb), 0)                         AS total_mb,
               SUM(CASE WHEN size_mb >= 10 THEN 1 ELSE 0 END)    AS large_docs,
               (SELECT COUNT(*) FROM archive_sections)           AS sections
        FROM archive_docs
        """
    )[0]


@app.get("/api/sections")
def sections():
    """Кількість і обсяг документів за розділами (для діаграми)."""
    return query(
        """
        SELECT s.id, s.name,
               COUNT(d.id)                  AS docs_count,
               COALESCE(SUM(d.size_mb), 0)  AS total_mb
        FROM archive_sections s
        LEFT JOIN archive_docs d ON d.section_id = s.id
        GROUP BY s.id, s.name
        ORDER BY docs_count DESC, s.name
        """
    )


@app.get("/api/docs")
def docs(section_id: Optional[int] = None, min_size: int = 0):
    """Список документів із фільтрами за розділом і мінімальним розміром."""
    sql = f"""
        SELECT d.id, d.title, d.size_mb,
               {DT_FMT} AS archived_at,
               s.name AS section
        FROM archive_docs d
        JOIN archive_sections s ON s.id = d.section_id
        WHERE d.size_mb >= %s
    """
    params = [min_size]
    if section_id is not None:
        sql += " AND d.section_id = %s"
        params.append(section_id)
    sql += " ORDER BY d.archived_at DESC"
    return query(sql, params)


@app.get("/api/timeline")
def timeline():
    """Надходження документів за місяцями."""
    return query(
        f"""
        SELECT {MONTH} AS month, COUNT(*) AS docs_count
        FROM archive_docs
        GROUP BY {MONTH_KEY}, {MONTH}
        ORDER BY {MONTH_KEY}
        """
    )


@app.post("/api/docs", status_code=201)
def add_doc(doc: DocIn):
    """Додає новий документ до архіву."""
    if not query("SELECT 1 FROM archive_sections WHERE id = %s", [doc.section_id]):
        raise HTTPException(404, "Розділ не знайдено")
    return query(
        f"""
        INSERT INTO archive_docs (id, title, size_mb, archived_at, section_id)
        VALUES ((SELECT COALESCE(MAX(id), 0) + 1 FROM archive_docs),
                %s, %s, {NOW}, %s)
        RETURNING id
        """,
        [doc.title, doc.size_mb, doc.section_id],
    )[0]
