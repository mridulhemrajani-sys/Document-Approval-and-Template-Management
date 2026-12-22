from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel


class FieldIssue(BaseModel):
    field: Optional[str] = None
    message: str


class RowIssue(BaseModel):
    row: int
    errors: List[FieldIssue]


class BatchPreview(BaseModel):
    batch_id: int
    total_rows: int
    valid_count: int
    invalid_count: int
    validation_errors: List[RowIssue]
    ignored_columns: List[str]


class BatchProgress(BaseModel):
    batch_id: int
    status: str
    total: int
    created: int
    failed: int
    invalid: int
    row_errors: List[RowIssue] = []


class SubmitAllResponse(BaseModel):
    submitted: int


class BatchSummary(BaseModel):
    """One row of the history list."""
    batch_id: int
    status: str
    template_name: str
    template_version: int
    title_pattern: str
    created_at: datetime
    total_rows: int
    total: int
    created: int
    failed: int
    invalid: int


class BatchDocument(BaseModel):
    id: int
    title: str
    status: str


class BatchDetail(BatchProgress):
    """Everything the batch page needs, in any state."""
    template_name: str
    template_version: int
    title_pattern: str
    created_at: datetime
    total_rows: int
    validation_errors: List[RowIssue] = []
    documents: List[BatchDocument] = []
    draft_count: int = 0
