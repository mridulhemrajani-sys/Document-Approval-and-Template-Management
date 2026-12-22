import io

import pytest
from fastapi import HTTPException, UploadFile
from openpyxl import Workbook

from services.bulk_service import MAX_ROWS, read_rows


def upload(name, content):
    return UploadFile(file=io.BytesIO(content), filename=name)


def test_reads_csv_and_skips_blank_lines():
    header, rows = read_rows(upload("a.csv", b"name,amount\nAsha,10\n\nRavi,20\n"))
    assert header == ["name", "amount"]
    assert rows == [(2, ["Asha", "10"]), (4, ["Ravi", "20"])]


def test_reads_xlsx():
    workbook = Workbook()
    workbook.active.append(["name", "amount"])
    workbook.active.append(["Asha", 10])
    buffer = io.BytesIO()
    workbook.save(buffer)

    header, rows = read_rows(upload("a.xlsx", buffer.getvalue()))
    assert header == ["name", "amount"]
    assert rows == [(2, ["Asha", "10"])]


@pytest.mark.parametrize("name, content", [
    ("a.txt", b"name\nAsha\n"),
    ("a.csv", b""),
    ("a.csv", b"name\n"),
    ("a.csv", b"name\n" + b"x\n" * (MAX_ROWS + 1)),
])
def test_rejects_bad_files(name, content):
    with pytest.raises(HTTPException) as error:
        read_rows(upload(name, content))
    assert error.value.status_code == 400
