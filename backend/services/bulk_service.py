import csv
import io
import os
import re
import tempfile
import zipfile
from datetime import date, datetime
from pathlib import Path

from fastapi import HTTPException, UploadFile
from pydantic import ValidationError
from sqlalchemy import update
from sqlalchemy.orm import Session, defer

import models
from db.session import SessionLocal
from models.bulk_batches import (
    BulkBatches,
    CANCELLED,
    CANCELLING,
    COMPLETED,
    COMPLETED_WITH_ERRORS,
    PROCESSING,
    QUEUED,
    VALIDATED,
)
from models.documents import StatusEnums
from schemas.documents import generate_dynamic_model
from services.docx_service import PLACEHOLDER_PATTERN
from services.document_service import DocumentService
from services.storage_service import StorageNotFound, StorageService

MAX_ROWS = 100
MAX_PHYSICAL_ROWS = 10_000  # guards against sheets padded with empty rows
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB
ALLOWED_EXTENSIONS = (".csv", ".xlsx", ".xls")


# ----------------------------------------------------------------------------
# File reading
# ----------------------------------------------------------------------------

def _cell_to_text(value) -> str:
    """Turn any cell value into a clean string so pydantic can coerce it."""
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        return str(int(value)) if value.is_integer() else repr(value)
    if isinstance(value, datetime):
        if value.time() == datetime.min.time():
            return value.date().isoformat()
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return str(value).strip()


def _read_csv(content: bytes):
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=400, detail="CSV files must be UTF-8 encoded"
        )

    try:
        dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel

    yield from csv.reader(io.StringIO(text, newline=""), dialect)


def _read_xlsx(content: bytes):
    from openpyxl import load_workbook

    try:
        workbook = load_workbook(
            io.BytesIO(content), read_only=True, data_only=True
        )
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail="Could not read the Excel file"
        ) from exc

    try:
        for row in workbook.worksheets[0].iter_rows(values_only=True):
            yield list(row)
    finally:
        workbook.close()


def _read_xls(content: bytes):
    import xlrd

    try:
        book = xlrd.open_workbook(file_contents=content)
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail="Could not read the Excel file"
        ) from exc

    sheet = book.sheet_by_index(0)

    for row_index in range(sheet.nrows):
        row = []
        for col_index in range(sheet.ncols):
            cell = sheet.cell(row_index, col_index)

            if cell.ctype == xlrd.XL_CELL_DATE:
                try:
                    row.append(
                        xlrd.xldate.xldate_as_datetime(cell.value, book.datemode)
                    )
                except Exception:
                    row.append(cell.value)
            elif cell.ctype == xlrd.XL_CELL_BOOLEAN:
                row.append(bool(cell.value))
            elif cell.ctype in (
                xlrd.XL_CELL_EMPTY,
                xlrd.XL_CELL_BLANK,
                xlrd.XL_CELL_ERROR,
            ):
                row.append(None)
            else:
                row.append(cell.value)

        yield row


def read_rows(file: UploadFile):
    """Return (header, [(spreadsheet_row_number, cells), ...]) as text."""
    filename = (file.filename or "").lower()
    extension = Path(filename).suffix

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only .csv, .xlsx and .xls files are allowed",
        )

    content = file.file.read(MAX_FILE_SIZE + 1)

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413, detail="File size cannot exceed 5 MB"
        )

    reader = {
        ".csv": _read_csv,
        ".xlsx": _read_xlsx,
        ".xls": _read_xls,
    }[extension]

    header = None
    data = []

    for physical_row, raw in enumerate(reader(content), start=1):
        if physical_row > MAX_PHYSICAL_ROWS:
            raise HTTPException(
                status_code=400,
                detail=f"A file can contain at most {MAX_ROWS} rows",
            )

        cells = [_cell_to_text(value) for value in raw]

        if not any(cells):
            continue

        if header is None:
            header = cells
            continue

        data.append((physical_row, cells))

        if len(data) > MAX_ROWS:
            raise HTTPException(
                status_code=400,
                detail=f"A file can contain at most {MAX_ROWS} rows",
            )

    if header is None:
        raise HTTPException(status_code=400, detail="The file is empty")

    if not data:
        raise HTTPException(
            status_code=400, detail="The file has a header but no data rows"
        )

    return header, data


# ----------------------------------------------------------------------------
# Validation helpers
# ----------------------------------------------------------------------------

def _map_headers(header: list, field_names: list):
    """Match headers to placeholder names: exact, ignoring case and spaces."""
    lookup = {}
    for name in field_names:
        key = name.lower()
        if key in lookup:
            raise HTTPException(
                status_code=422,
                detail="This template has placeholders that differ only by "
                       "letter case, which bulk upload does not support",
            )
        lookup[key] = name

    column_to_field = {}
    ignored = []
    seen = set()

    for index, raw_name in enumerate(header):
        key = raw_name.strip().lower()

        if not key:
            continue

        if key in seen:
            raise HTTPException(
                status_code=422, detail=f"Duplicate column '{raw_name}'"
            )
        seen.add(key)

        if key in lookup:
            column_to_field[index] = lookup[key]
        else:
            ignored.append(raw_name)

    return column_to_field, ignored


def _render_title(pattern: str, raw_values: dict):
    missing = []

    def substitute(match):
        name = match.group(1)
        value = raw_values.get(name, "")
        if not value:
            missing.append(name)
            return ""
        return value

    title = PLACEHOLDER_PATTERN.sub(substitute, pattern).strip()
    return title, missing


def _format_errors(exc: ValidationError):
    issues = []
    for error in exc.errors():
        location = error.get("loc") or ()
        issues.append(
            {
                "field": str(location[0]) if location else None,
                "message": error.get("msg", "Invalid value"),
            }
        )
    return issues


def _unique_name(title: str, used: set) -> str:
    base_name = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", title).strip(" .")[:120]
    base_name = base_name or "document"

    candidate = f"{base_name}.docx"
    counter = 2

    while candidate.lower() in used:
        candidate = f"{base_name} ({counter}).docx"
        counter += 1

    used.add(candidate.lower())
    return candidate


class BulkService:

    # ------------------------------------------------------------------
    # Upload and validation
    # ------------------------------------------------------------------

    @staticmethod
    def create_from_upload(
        db: Session,
        template_version_id: int,
        file: UploadFile,
        title_pattern: str,
        current_user: models.User,
    ):
        title_pattern = (title_pattern or "").strip()

        if not title_pattern:
            raise HTTPException(
                status_code=422, detail="A title pattern is required"
            )

        db_version = DocumentService.get_version(template_version_id, db)

        if not db_version:
            raise HTTPException(
                status_code=404, detail="Template version not found."
            )

        parent = (
            db.query(models.Template)
            .filter(models.Template.id == db_version.template_id)
            .first()
        )

        if parent is None or parent.is_archived:
            raise HTTPException(
                status_code=400,
                detail="This template is archived and cannot be used "
                       "to create documents.",
            )

        template = DocumentService.convert_to_schema(db_version)
        field_names = [field.name for field in template.fields_schema]

        unknown = set(PLACEHOLDER_PATTERN.findall(title_pattern)) - set(
            field_names
        )
        if unknown:
            raise HTTPException(
                status_code=422,
                detail={
                    "message": "The title pattern uses fields that are not "
                               "in this template",
                    "unknown_fields": sorted(unknown),
                },
            )

        header, data = read_rows(file)
        column_to_field, ignored = _map_headers(header, field_names)

        mapped = set(column_to_field.values())
        missing_columns = [
            field.name
            for field in template.fields_schema
            if field.required and field.name not in mapped
        ]
        if missing_columns:
            raise HTTPException(
                status_code=422,
                detail={
                    "message": "The file is missing required columns",
                    "missing_columns": missing_columns,
                },
            )

        DynamicModel = generate_dynamic_model(template)

        valid_rows = []
        invalid_rows = []

        for row_number, cells in data:
            raw = {}
            for index, field_name in column_to_field.items():
                value = cells[index] if index < len(cells) else ""
                if value != "":
                    raw[field_name] = value

            issues = []
            fields = None

            try:
                fields = DynamicModel(**raw).model_dump(exclude_unset=True)
            except ValidationError as exc:
                issues.extend(_format_errors(exc))

            title, missing_for_title = _render_title(title_pattern, raw)
            already_reported = {issue["field"] for issue in issues}

            for name in missing_for_title:
                if name not in already_reported:
                    issues.append(
                        {
                            "field": name,
                            "message": "Needed for the document title but empty",
                        }
                    )

            if issues:
                invalid_rows.append({"row": row_number, "errors": issues})
            else:
                valid_rows.append(
                    {"row": row_number, "title": title, "fields": fields}
                )

        if not valid_rows:
            raise HTTPException(
                status_code=422,
                detail={
                    "message": "No valid rows found in the file",
                    "validation_errors": invalid_rows,
                },
            )

        batch = BulkBatches(
            author_id=current_user.id,
            template_version_id=template_version_id,
            title_pattern=title_pattern,
            status=VALIDATED,
            total_rows=len(data),
            valid_count=len(valid_rows),
            invalid_count=len(invalid_rows),
            rows=valid_rows,
            validation_errors=invalid_rows,
        )

        db.add(batch)
        db.commit()
        db.refresh(batch)

        return batch, ignored

    # ------------------------------------------------------------------
    # Lookups and progress
    # ------------------------------------------------------------------

    @staticmethod
    def get_owned_batch(db: Session, batch_id: int, current_user: models.User):
        batch = (
            db.query(BulkBatches)
            .filter(
                BulkBatches.id == batch_id,
                BulkBatches.author_id == current_user.id,
            )
            .first()
        )

        if not batch:
            raise HTTPException(status_code=404, detail="Batch not found.")

        return batch

    @staticmethod
    def progress_payload(batch: BulkBatches) -> dict:
        return {
            "batch_id": batch.id,
            "status": batch.status,
            "total": batch.valid_count,
            "created": batch.created_count,
            "failed": batch.failed_count,
            "invalid": batch.invalid_count,
            "row_errors": batch.row_errors or [],
        }

    @staticmethod
    def list_batches(db: Session, current_user: models.User, limit: int = 50):
        """History: this author's batches, newest first.

        Batches that were uploaded but never started are left out, because
        they are drafts of a request rather than history.
        """
        rows = (
            db.query(
                BulkBatches,
                models.Template.name,
                models.TemplateVersions.version,
            )
            .options(
                defer(BulkBatches.rows),
                defer(BulkBatches.validation_errors),
                defer(BulkBatches.row_errors),
            )
            .join(
                models.TemplateVersions,
                models.TemplateVersions.id == BulkBatches.template_version_id,
            )
            .join(
                models.Template,
                models.Template.id == models.TemplateVersions.template_id,
            )
            .filter(
                BulkBatches.author_id == current_user.id,
                BulkBatches.status != VALIDATED,
                # Older "cancel" calls on an unstarted batch left these behind
                ~(
                    (BulkBatches.status == CANCELLED)
                    & BulkBatches.celery_task_id.is_(None)
                ),
            )
            .order_by(BulkBatches.id.desc())
            .limit(limit)
            .all()
        )

        return [
            {
                "batch_id": batch.id,
                "status": batch.status,
                "template_name": template_name,
                "template_version": template_version,
                "title_pattern": batch.title_pattern,
                "created_at": batch.created_at,
                "total_rows": batch.total_rows,
                "total": batch.valid_count,
                "created": batch.created_count,
                "failed": batch.failed_count,
                "invalid": batch.invalid_count,
            }
            for batch, template_name, template_version in rows
        ]

    @staticmethod
    def detail_payload(db: Session, batch: BulkBatches) -> dict:
        version = db.get(models.TemplateVersions, batch.template_version_id)
        template = db.get(models.Template, version.template_id) if version else None

        documents = (
            db.query(
                models.Documents.id,
                models.Documents.title,
                models.Documents.status,
            )
            .filter(
                models.Documents.batch_id == batch.id,
                models.Documents.author_id == batch.author_id,
            )
            .order_by(models.Documents.id)
            .all()
        )

        return {
            **BulkService.progress_payload(batch),
            "template_name": template.name if template else "Deleted template",
            "template_version": version.version if version else 0,
            "title_pattern": batch.title_pattern,
            "created_at": batch.created_at,
            "total_rows": batch.total_rows,
            "validation_errors": batch.validation_errors or [],
            "documents": [
                {"id": doc_id, "title": title, "status": doc_status.value}
                for doc_id, title, doc_status in documents
            ],
            "draft_count": sum(
                1 for _, _, doc_status in documents
                if doc_status == StatusEnums.DRAFT
            ),
        }

    @staticmethod
    def discard(db: Session, batch: BulkBatches):
        """Remove a batch that was validated but never started."""
        if batch.status != VALIDATED:
            raise HTTPException(
                status_code=409,
                detail="Only a batch that has not been started can be discarded.",
            )

        db.delete(batch)
        db.commit()

    @staticmethod
    def read_progress(batch_id: int, author_id: int):
        """Fresh, short-lived session used by the SSE stream."""
        db = SessionLocal()
        try:
            batch = (
                db.query(BulkBatches)
                .filter(
                    BulkBatches.id == batch_id,
                    BulkBatches.author_id == author_id,
                )
                .first()
            )
            return BulkService.progress_payload(batch) if batch else None
        finally:
            db.close()

    # ------------------------------------------------------------------
    # Start, cancel, submit, download
    # ------------------------------------------------------------------

    @staticmethod
    def start(db: Session, batch: BulkBatches):
        # Imported here so the API can load without the worker module
        from tasks.bulk_tasks import process_batch

        moved = db.execute(
            update(BulkBatches)
            .where(BulkBatches.id == batch.id, BulkBatches.status == VALIDATED)
            .values(status=QUEUED)
            .execution_options(synchronize_session=False)
        )

        if moved.rowcount == 0:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail="This batch has already been started or cancelled.",
            )

        db.commit()

        try:
            result = process_batch.apply_async(args=[batch.id])
        except Exception:
            db.execute(
                update(BulkBatches)
                .where(BulkBatches.id == batch.id, BulkBatches.status == QUEUED)
                .values(status=VALIDATED)
                .execution_options(synchronize_session=False)
            )
            db.commit()
            raise HTTPException(
                status_code=503,
                detail="Could not queue the job. Is Redis running?",
            )

        db.execute(
            update(BulkBatches)
            .where(BulkBatches.id == batch.id)
            .values(celery_task_id=result.id)
            .execution_options(synchronize_session=False)
        )
        db.commit()
        db.refresh(batch)

        return batch

    @staticmethod
    def request_cancel(db: Session, batch: BulkBatches):
        if batch.status == VALIDATED:
            batch.status = CANCELLED
            batch.rows = []
            db.commit()
            db.refresh(batch)
            return batch

        moved = db.execute(
            update(BulkBatches)
            .where(
                BulkBatches.id == batch.id,
                BulkBatches.status.in_([QUEUED, PROCESSING]),
            )
            .values(status=CANCELLING)
            .execution_options(synchronize_session=False)
        )

        if moved.rowcount == 0:
            db.rollback()
            db.refresh(batch)

            if batch.status in (CANCELLING, CANCELLED):
                return batch

            raise HTTPException(
                status_code=409,
                detail="This batch can no longer be cancelled.",
            )

        db.commit()
        db.refresh(batch)
        return batch

    @staticmethod
    def submit_all(db: Session, batch: BulkBatches) -> int:
        if batch.status not in (COMPLETED, COMPLETED_WITH_ERRORS):
            raise HTTPException(
                status_code=409,
                detail="Documents can be submitted only after generation "
                       "has finished.",
            )

        result = db.execute(
            update(models.Documents)
            .where(
                models.Documents.batch_id == batch.id,
                models.Documents.author_id == batch.author_id,
                models.Documents.status == StatusEnums.DRAFT,
            )
            .values(status=StatusEnums.SUBMITTED)
            .execution_options(synchronize_session=False)
        )
        db.commit()

        return result.rowcount

    @staticmethod
    def build_zip(db: Session, batch: BulkBatches) -> str:
        if batch.status not in (COMPLETED, COMPLETED_WITH_ERRORS):
            raise HTTPException(
                status_code=409,
                detail="The ZIP is available only after generation has "
                       "finished.",
            )

        documents = (
            db.query(models.Documents)
            .filter(models.Documents.batch_id == batch.id)
            .order_by(models.Documents.id)
            .all()
        )

        handle = tempfile.NamedTemporaryFile(suffix=".zip", delete=False)
        handle.close()

        used_names = set()
        added = 0

        try:
            with zipfile.ZipFile(handle.name, "w", zipfile.ZIP_DEFLATED) as zf:
                for document in documents:
                    if not document.generated_file_path:
                        continue

                    try:
                        content = StorageService.get_bytes(
                            document.generated_file_path
                        )
                    except StorageNotFound:
                        continue

                    zf.writestr(
                        _unique_name(document.title, used_names), content
                    )
                    added += 1
        except Exception:
            os.unlink(handle.name)
            raise

        if added == 0:
            os.unlink(handle.name)
            raise HTTPException(
                status_code=404,
                detail="No generated documents were found for this batch.",
            )

        return handle.name
