from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from sqlalchemy.orm import Session

from db import get_db
from security.role_check import UserRoles, RoleChecker
from schemas.documents import DocumentsResponse, ReviewerDecisionRequest
import models
from services.review_service import ReviewService
from services.storage_service import StorageService


review_routers = APIRouter(tags=["Review"])


@review_routers.get("/review", response_model=List[DocumentsResponse])
def get_review_docs(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(RoleChecker([UserRoles.REVIEWER]))
):
    return ReviewService.get_to_review_docs(db, current_user)


@review_routers.get("/review/{id}", response_model=DocumentsResponse)
def get_document(
    id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(RoleChecker([UserRoles.REVIEWER]))
):
    return ReviewService.view_document_to_review(id, db, current_user)


@review_routers.patch("/review/change/{id}", response_model=DocumentsResponse)
def request_change(
    id: int,
    payload: ReviewerDecisionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(RoleChecker([UserRoles.REVIEWER]))
):
    document = ReviewService.check_document_status_or_view_document(
        db, current_user, id
    )

    return ReviewService.request_change(
        db, document, payload.comment
    )


@review_routers.patch("/review/approve/{id}", response_model=DocumentsResponse)
def approve_document(
    id: int,
    payload: ReviewerDecisionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(RoleChecker([UserRoles.REVIEWER]))
):
    document = ReviewService.check_document_status_or_view_document(
        db, current_user, id
    )

    return ReviewService.approve_doc(
        document, db, payload.comment
    )


@review_routers.patch("/review/reject/{id}", response_model=DocumentsResponse)
def reject_document(
    id: int,
    payload: ReviewerDecisionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(RoleChecker([UserRoles.REVIEWER]))
):
    document = ReviewService.check_document_status_or_view_document(
        db, current_user, id
    )

    return ReviewService.reject_doc(
        document, db, payload.comment
    )


@review_routers.get("/review/{id}/download")
def download_review_document(
    id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(RoleChecker([UserRoles.REVIEWER]))
):
    document = ReviewService.view_document_to_review(
        id, db, current_user
    )

    if not document.generated_file_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Generated document is not available."
        )

    return StorageService.as_download(
        document.generated_file_path, f"{document.title}.docx"
    )
