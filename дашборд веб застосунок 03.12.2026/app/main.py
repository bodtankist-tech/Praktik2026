"""Вебзастосунок «Дашборд навчального архіву» (варіант № 08).

Запуск:  uvicorn main:app --reload
Підключення до БД задається змінною середовища DATABASE_URL, наприклад:
    postgresql://postgres:postgres@localhost:5432/archive_db
"""
import os
from pathlib import Path

import psycopg2
import psycopg2.extras
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

DATABASE_URL = os.getenv(
    "DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/archive_db"
)
STATIC_DIR = Path(__file__).parent / "static"

app = FastAPI(title="Навчальний архів — API")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


def query(sql, params=None, fetch=True):
    """Виконує SQL-запит і повертає рядки як словники."""
    with psycopg2.connect(DATABASE_URL) as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(sql, params)
            return cur.fetchall() if fetch else None


class DocIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    size_mb: int = Field(ge=0)
    section_id: int


@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/summary")
def summary():
    """Ключові показники для карток дашборду."""
    row = query(
        """
        SELECT COUNT(*)                                   AS total_docs,
               COALESCE(SUM(size_mb), 0)                  AS total_mb,
               COUNT(*) FILTER (WHERE size_mb >= 10)      AS large_docs,
               (SELECT COUNT(*) FROM archive_sections)    AS sections
        FROM archive_docs
        """
    )[0]
    return row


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
def docs(section_id: int | None = None, min_size: int = 0):
    """Список документів із фільтрами за розділом і мінімальним розміром."""
    sql = """
        SELECT d.id, d.title, d.size_mb,
               to_char(d.archived_at, 'DD.MM.YYYY HH24:MI') AS archived_at,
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
        """
        SELECT to_char(date_trunc('month', archived_at), 'MM.YYYY') AS month,
               COUNT(*) AS docs_count
        FROM archive_docs
        GROUP BY date_trunc('month', archived_at)
        ORDER BY date_trunc('month', archived_at)
        """
    )


@app.post("/api/docs", status_code=201)
def add_doc(doc: DocIn):
    """Додає новий документ до архіву."""
    if not query("SELECT 1 FROM archive_sections WHERE id = %s", [doc.section_id]):
        raise HTTPException(404, "Розділ не знайдено")
    return query(
        """
        INSERT INTO archive_docs (id, title, size_mb, archived_at, section_id)
        VALUES ((SELECT COALESCE(MAX(id), 0) + 1 FROM archive_docs),
                %s, %s, NOW(), %s)
        RETURNING id
        """,
        [doc.title, doc.size_mb, doc.section_id],
    )[0]
