-- =====================================================================
-- Екзаменаційне завдання, варіант № 08
-- Кейс: Облік документів навчального архіву
-- СКБД: PostgreSQL
-- =====================================================================

-- Створення бази (виконати окремо від імені postgres, за потреби):
-- CREATE DATABASE archive_db;
-- \c archive_db

DROP TABLE IF EXISTS archive_docs;
DROP TABLE IF EXISTS archive_sections;

-- ---------------------------------------------------------------------
-- 1. Таблиці за ER-схемою (зв'язок 1:N archive_sections.id -> archive_docs.section_id)
-- ---------------------------------------------------------------------
CREATE TABLE archive_sections (
    id   INTEGER PRIMARY KEY,
    name VARCHAR(100) NOT NULL
);

CREATE TABLE archive_docs (
    id          INTEGER PRIMARY KEY,
    title       VARCHAR(200) NOT NULL,
    size_mb     INTEGER      NOT NULL CHECK (size_mb >= 0),
    archived_at TIMESTAMP    NOT NULL,
    section_id  INTEGER      NOT NULL REFERENCES archive_sections(id)
);

-- ---------------------------------------------------------------------
-- 2. Тестові (синтетичні) дані
-- ---------------------------------------------------------------------
INSERT INTO archive_sections (id, name) VALUES
    (1, 'Навчальні плани'),
    (2, 'Методичні матеріали'),
    (3, 'Звіти про навчання'),
    (4, 'Накази та розпорядження'),
    (5, 'Екзаменаційні матеріали');

INSERT INTO archive_docs (id, title, size_mb, archived_at, section_id) VALUES
    (1,  'Навчальний план 2025/2026',             12, '2026-09-01 09:15', 1),
    (2,  'Робоча програма дисципліни ІТ ІАЗ',      4, '2026-09-02 10:40', 1),
    (3,  'Навчальний план магістратури',           18, '2026-09-03 14:05', 1),
    (4,  'Методичні вказівки до практичних',        7, '2026-09-05 11:20', 2),
    (5,  'Посібник з PostgreSQL',                  35, '2026-09-08 16:30', 2),
    (6,  'Збірник задач з Python',                 22, '2026-09-10 08:50', 2),
    (7,  'Методичка з FastAPI',                     9, '2026-09-12 13:10', 2),
    (8,  'Звіт про навчальний збір',               15, '2026-10-01 15:00', 3),
    (9,  'Звіт кафедри за І семестр',               6, '2026-10-15 12:00', 3),
    (10, 'Наказ про початок навчального року',      1, '2026-08-28 09:00', 4),
    (11, 'Розпорядження про практику',              2, '2026-10-20 10:30', 4),
    (12, 'Наказ про склад екзаменаційної комісії',  1, '2026-11-02 09:45', 4),
    (13, 'Екзаменаційні білети ІТ ІАЗ',             3, '2026-11-20 11:00', 5),
    (14, 'Відеозапис захисту проєктів',            48, '2026-11-25 17:20', 5),
    (15, 'Протоколи екзаменів',                    11, '2026-11-28 16:00', 5),
    (16, 'Аудіолекції дисципліни',                 64, '2026-11-30 18:10', 2);

-- ---------------------------------------------------------------------
-- 3. Сім запитів SELECT
-- ---------------------------------------------------------------------

-- 1. SELECT * — усі архівні документи
SELECT * FROM archive_docs;

-- 2. Стовпці — назва та розмір документа
SELECT title, size_mb FROM archive_docs;

-- 3. WHERE — документи з size_mb >= 10
SELECT id, title, size_mb
FROM archive_docs
WHERE size_mb >= 10;

-- 4. JOIN — назва документа та розділ архіву
SELECT d.title   AS document,
       s.name    AS section
FROM archive_docs d
JOIN archive_sections s ON s.id = d.section_id;

-- 5. GROUP BY — кількість документів за розділами
SELECT s.name    AS section,
       COUNT(d.id) AS docs_count
FROM archive_sections s
JOIN archive_docs d ON d.section_id = s.id
GROUP BY s.name;

-- 6. HAVING — розділи з кількістю документів понад 2
SELECT s.name    AS section,
       COUNT(d.id) AS docs_count
FROM archive_sections s
JOIN archive_docs d ON d.section_id = s.id
GROUP BY s.name
HAVING COUNT(d.id) > 2;

-- 7. ORDER BY — запит п. 6, відсортований за кількістю за спаданням
SELECT s.name    AS section,
       COUNT(d.id) AS docs_count
FROM archive_sections s
JOIN archive_docs d ON d.section_id = s.id
GROUP BY s.name
HAVING COUNT(d.id) > 2
ORDER BY docs_count DESC;
