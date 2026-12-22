from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, text
from sqlalchemy.dialects.postgresql import JSONB

from db.base import base

VALIDATED = "validated"
QUEUED = "queued"
PROCESSING = "processing"
CANCELLING = "cancelling"
CANCELLED = "cancelled"
COMPLETED = "completed"
COMPLETED_WITH_ERRORS = "completed_with_errors"
FAILED = "failed"

TERMINAL_STATUSES = (COMPLETED, COMPLETED_WITH_ERRORS, FAILED, CANCELLED)


class BulkBatches(base):
    __tablename__ = "bulk_batches"

    id = Column(Integer, nullable=False, primary_key=True)
    author_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    template_version_id = Column(Integer, ForeignKey("template_versions.id", ondelete="CASCADE"), nullable=False,)
    title_pattern = Column(String, nullable=False)
    status = Column(String, nullable=False, default=VALIDATED, index=True)

    # Rows in the uploaded file / valid rows / invalid rows
    total_rows = Column(Integer, nullable=False, default=0)
    valid_count = Column(Integer, nullable=False, default=0)
    invalid_count = Column(Integer, nullable=False, default=0)

    # Progress of the background job
    created_count = Column(Integer, nullable=False, default=0)
    failed_count = Column(Integer, nullable=False, default=0)

    # Valid rows waiting to be generated: [{"row", "title", "fields"}]
    # Cleared once the batch reaches a final state
    rows = Column(JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb"))
    # [{"row": int, "errors": [{"field": str | None, "message": str}]}]
    validation_errors = Column(JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb"))
    row_errors = Column(JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb"))

    celery_task_id = Column(String, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
