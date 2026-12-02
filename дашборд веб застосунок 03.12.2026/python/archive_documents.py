def archive_documents(n):
    """Підраховує кількість документів, що надійшли до архіву за n днів.

    Щодня надходить 10 документів, а кожного третього дня — ще 5 додатково.
    """
    total = 0
    for day in range(1, n + 1):
        if day % 3 == 0:
            total += 10 + 5
        else:
            total += 10
    return total


# Перевірка: archive_documents(6) -> 70 документів
print(archive_documents(6), "документів")
