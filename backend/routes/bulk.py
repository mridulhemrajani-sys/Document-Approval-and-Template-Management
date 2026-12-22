import asyncio
import json
import os
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

import models
from db import get_db
from models.bulk_batches import TERMINAL_STATUSES
from models.users import UserRoles
from schemas.bulk import (
    BatchDetail,
    BatchPreview,
    BatchProgress,
    BatchSummary,
    SubmitAllResponse,
)
from security.role_check import RoleChecker
from services.bulk_service import BulkService

bulk_router = APIRouter(prefix="/bulk", tags=["Bulk documents"])

author_only = RoleChecker([UserRoles.AUTHOR])


# Step 1: upload the file, validate every row, get a preview
@bulk_router.post("/{template_version_id}/upload", response_model=BatchPreview)
def upload_file(
    template_version_id: int,
    file: UploadFile = File(...),
    title_pattern: str = Form(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(author_only),
):
    batch, ignored_columns = BulkService.create_from_upload(
        db, template_version_id, file, title_pattern, current_user
    )

    return {
        "batch_id": batch.id,
        "total_rows": batch.total_rows,
        "valid_count": batch.valid_count,
        "invalid_count": batch.invalid_count,
        "validation_errors": batch.validation_errors,
        "ignored_columns": ignored_columns,
    }


# Step 2: confirm, which queues the Celery job
@bulk_router.post("/{batch_id}/start", response_model=BatchProgress, status_code=202)
def start_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(author_only),
):
    batch = BulkService.get_owned_batch(db, batch_id, current_user)
    batch = BulkService.start(db, batch)
    return BulkService.progress_payload(batch)


# History of this author's batches, newest first
@bulk_router.get("", response_model=List[BatchSummary])
def list_batches(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(author_only),
):
    return BulkService.list_batches(db, current_user, limit)


# One batch in any state: preview data, progress, results and its documents
@bulk_router.get("/{batch_id}", response_model=BatchDetail)
def get_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(author_only),
):
    batch = BulkService.get_owned_batch(db, batch_id, current_user)
    return BulkService.detail_payload(db, batch)


# Throw away an uploaded batch that was never started
@bulk_router.delete("/{batch_id}", status_code=204)
def discard_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(author_only),
):
    batch = BulkService.get_owned_batch(db, batch_id, current_user)
    BulkService.discard(db, batch)
    return Response(status_code=204)


# Step 3: live progress over Server-Sent Events
@bulk_router.get("/{batch_id}/events")
async def stream_progress(
    batch_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(author_only),
):
    user_id = current_user.id

    # Release the pooled connection held by the auth dependencies.
    # The stream opens its own short sessions instead.
    db.close()

    first = await asyncio.to_thread(BulkService.read_progress, batch_id, user_id)

    if first is None:
        raise HTTPException(status_code=404, detail="Batch not found.")

    async def event_stream():
        payload = first
        last_sent = None
        idle_ticks = 0

        while payload is not None:
            if await request.is_disconnected():
                return

            snapshot = json.dumps(payload, sort_keys=True)

            if snapshot != last_sent:
                last_sent = snapshot
                idle_ticks = 0
                yield f"event: progress\ndata: {snapshot}\n\n"

                if payload["status"] in TERMINAL_STATUSES:
                    yield "event: done\ndata: {}\n\n"
                    return
            else:
                idle_ticks += 1
                if idle_ticks % 15 == 0:
                    yield ": keep-alive\n\n"

            await asyncio.sleep(1)
            payload = await asyncio.to_thread(
                BulkService.read_progress, batch_id, user_id
            )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@bulk_router.post("/{batch_id}/cancel", response_model=BatchProgress)
def cancel_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(author_only),
):
    batch = BulkService.get_owned_batch(db, batch_id, current_user)
    batch = BulkService.request_cancel(db, batch)
    return BulkService.progress_payload(batch)


@bulk_router.post("/{batch_id}/submit", response_model=SubmitAllResponse)
def submit_all(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(author_only),
):
    batch = BulkService.get_owned_batch(db, batch_id, current_user)
    return {"submitted": BulkService.submit_all(db, batch)}


@bulk_router.get("/{batch_id}/download")
def download_zip(
    batch_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(author_only),
):
    batch = BulkService.get_owned_batch(db, batch_id, current_user)
    zip_path = BulkService.build_zip(db, batch)

    return FileResponse(
        path=zip_path,
        filename=f"batch-{batch.id}.zip",
        media_type="application/zip",
        background=BackgroundTask(os.unlink, zip_path),
    )
