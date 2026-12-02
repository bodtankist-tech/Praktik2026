"""Запуск дашборду (екзамен 03.12.2026) з кореня репозиторію.

    python Praktik2026/dashboard.py
    (якщо команда python не знайдена: py Praktik2026/dashboard.py)

Параметри передаються далі в start.py: --sqlite, --reset.
"""
import runpy
import sys
from pathlib import Path

folder = next(Path(__file__).resolve().parent.glob("*03.12.2026"))
sys.argv[0] = str(folder / "start.py")
runpy.run_path(sys.argv[0], run_name="__main__")
