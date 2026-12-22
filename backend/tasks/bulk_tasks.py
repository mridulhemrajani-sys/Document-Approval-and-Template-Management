import logging

from sqlalchemy import update

import models
from celery_app import celery_app
from db.session import SessionLocal
from models.bulk_batches import (
    BulkBatches,
    CANCELLED,
    CANCELLING,
    COMPLETED,
    COMPLETED_WITH_ERRORS,
    FAILED,
    PROCESSING,
    QUEUED,
)
from services.document_generation_service import DocumentGenerationService
from services.storage_service import StorageService

logger = logging.getLogger(__name__)


def _current_status(db, batch_id: int):
    return (
        db.query(BulkBatches.status)
        .filter(BulkBatches.id == batch_id)
        .scalar()
    )


def _cancel_cleanup(db, batch_id: int):
    """Delete every document (and file) this batch created, then mark it cancelled."""
    documents = (
        db.query(models.Documents)
        .filter(models.Documents.batch_id == batch_id)
        .all()
    )

    for document in documents:
        if document.generated_file_path:
            DocumentGenerationService.delete_generated_document(
                document.generated_file_path
            )
        db.delete(document)

    db.execute(
        update(BulkBatches)
        .where(BulkBatches.id == batch_id)
        .values(status=CANCELLED, rows=[], created_count=0)
    )
    db.commit()


def _process_row(
    db, batch_id, author_id, version_id, template_key, template_bytes, row
):
    generated_path = None

    try:
        generated_path = DocumentGenerationService.generate_document(
            template_file_path=template_key,
            fields=row["fields"],
            template_bytes=template_bytes,
        )

        db.add(
            models.Documents(
                title=row["title"],
                author_id=author_id,
                template_version_id=version_id,
                fields=row["fields"],
                generated_file_path=generated_path,
                batch_id=batch_id,
            )
        )
        db.execute(
            update(BulkBatches)
            .where(BulkBatches.id == batch_id)
            .values(created_count=BulkBatches.created_count + 1)
        )
        db.commit()

    except Exception:
        logger.exception(
            "Bulk batch %s: row %s failed", batch_id, row.get("row")
        )
        db.rollback()

        if generated_path:
            DocumentGenerationService.delete_generated_document(generated_path)

        batch = db.get(BulkBatches, batch_id)
        batch.failed_count = batch.failed_count + 1
        batch.row_errors = [
            *(batch.row_errors or []),
            {
                "row": row["row"],
                "errors": [
                    {
                        "field": None,
                        "message": "The document could not be generated",
                    }
                ],
            },
        ]
        db.commit()


def _run(db, batch_id: int):
    # queued -> processing. After a worker restart the batch is already
    # "processing" and we simply resume.
    db.execute(
        update(BulkBatches)
        .where(BulkBatches.id == batch_id, BulkBatches.status == QUEUED)
        .values(status=PROCESSING)
    )
    db.commit()

    batch = db.get(BulkBatches, batch_id)
    if batch is None:
        return

    if batch.status == CANCELLING:
        _cancel_cleanup(db, batch_id)
        return

    if batch.status != PROCESSING:
        return

    version = db.get(models.TemplateVersions, batch.template_version_id)
    if version is None:
        raise RuntimeError("Template version no longer exists")

    rows = list(batch.rows or [])
    author_id = batch.author_id
    version_id = version.id
    template_key = version.file_path

    # Download the template once for the whole batch, not once per row
    template_bytes = StorageService.get_bytes(template_key)

    # Every processed row increments exactly one of these counters,
    # so they tell us where to resume after a restart.
    start = batch.created_count + batch.failed_count

    for row in rows[start:]:
        if _current_status(db, batch_id) == CANCELLING:
            _cancel_cleanup(db, batch_id)
            return

        _process_row(
            db, batch_id, author_id, version_id, template_key, template_bytes, row
        )

    batch = db.query(BulkBatches).filter(BulkBatches.id == batch_id).one()

    if batch.failed_count == 0:
        final_status = COMPLETED
    elif batch.created_count == 0:
        final_status = FAILED
    else:
        final_status = COMPLETED_WITH_ERRORS

    result = db.execute(
        update(BulkBatches)
        .where(BulkBatches.id == batch_id, BulkBatches.status == PROCESSING)
        .values(status=final_status, rows=[])
    )
    db.commit()

    # Nothing updated means a cancel request arrived after the last row
    if result.rowcount == 0 and _current_status(db, batch_id) == CANCELLING:
        _cancel_cleanup(db, batch_id)


@celery_app.task(name="bulk.process_batch", acks_late=True)
def process_batch(batch_id: int):
    db = SessionLocal()

    try:
        _run(db, batch_id)

    except Exception:
        logger.exception("Bulk batch %s crashed", batch_id)
        db.rollback()
        db.execute(
            update(BulkBatches)
            .where(
                BulkBatches.id == batch_id,
                BulkBatches.status.in_([QUEUED, PROCESSING, CANCELLING]),
            )
            .values(status=FAILED)
        )
        db.commit()

    finally:
        db.close()
