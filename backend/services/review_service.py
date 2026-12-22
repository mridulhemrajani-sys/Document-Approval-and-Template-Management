from fastapi import status, HTTPException
from sqlalchemy.orm import Session

import models
from models.documents import StatusEnums


class ReviewService:

    @staticmethod
    def get_to_review_docs(db: Session, current_user: models.User):
        return db.query(models.Documents).filter(
            models.Documents.reviewer_id == current_user.id,
            models.Documents.status == StatusEnums.IN_REVIEW
        ).all()

    @staticmethod
    def check_document_status_or_view_document(
        db: Session,
        current_user: models.User,
        id: int
    ):
        document = db.query(models.Documents).filter(
            models.Documents.id == id,
            models.Documents.reviewer_id == current_user.id
        ).first()

        if document is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document not found."
            )

        if document.status != StatusEnums.IN_REVIEW:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This document is not currently available for review."
            )

        return document

    @staticmethod
    def validate_comment(comment: str | None):
        if not comment or not comment.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="A comment is required for this decision."
            )

        return comment.strip()

    @staticmethod
    def request_change(
        db: Session,
        document: models.Documents,
        comment: str
    ):
        document.reviewer_comment = ReviewService.validate_comment(comment)
        document.status = StatusEnums.CHANGES_REQUESTED

        db.commit()
        db.refresh(document)

        return document

    @staticmethod
    def view_document_to_review(
        id: int,
        db: Session,
        current_user: models.User
    ):
        document = db.query(models.Documents).filter(
            models.Documents.id == id,
            models.Documents.reviewer_id == current_user.id
        ).first()

        if document is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="This document does not exist or is not assigned to you."
            )

        return document

    @staticmethod
    def approve_doc(
        document: models.Documents,
        db: Session,
        comment: str | None = None
    ):
        document.status = StatusEnums.APPROVED
        document.reviewer_comment = comment.strip() if comment and comment.strip() else None

        db.commit()
        db.refresh(document)

        return document

    @staticmethod
    def reject_doc(
        document: models.Documents,
        db: Session,
        comment: str
    ):
        document.reviewer_comment = ReviewService.validate_comment(comment)
        document.status = StatusEnums.REJECTED

        db.commit()
        db.refresh(document)

        return document