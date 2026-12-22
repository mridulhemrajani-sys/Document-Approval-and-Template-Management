import io

from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session
from sqlalchemy import func

import models
from schemas.templates import Template, CreateTemplateVersion, UpdateFieldsSchema
from services.docx_service import DocxService
from services.storage_service import (
    DOCX_CONTENT_TYPE,
    StorageNotFound,
    StorageService,
)


MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


class TemplateService:

    @staticmethod
    def save_docx_file(file: UploadFile):
        if not file.filename or not file.filename.lower().endswith(".docx"):
            raise HTTPException(
                status_code=400,
                detail="Only .docx files are allowed"
            )

        file_content = file.file.read(MAX_FILE_SIZE + 1)

        if len(file_content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="File size cannot exceed 10 MB"
            )

        # Validate that this is a readable DOCX and extract the placeholders
        # before anything is stored
        try:
            fields_schema = DocxService.extract_placeholders(
                io.BytesIO(file_content)
            )
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail="Invalid or unreadable DOCX file"
            ) from exc

        # The key returned here is what gets saved in template_versions.file_path
        key = StorageService.new_key(StorageService.TEMPLATE_PREFIX)
        StorageService.put_bytes(key, file_content, DOCX_CONTENT_TYPE)

        return key, file.filename, fields_schema

    @staticmethod
    def create_new_template(
        template_data: Template,
        file: UploadFile,
        db: Session,
        current_user: models.User
    ):
        file_path, original_filename, fields_schema = (
            TemplateService.save_docx_file(file)
        )

        try:
            new_template = models.Template(
                name=template_data.name,
                description=template_data.description,
                created_by=current_user.id
            )

            db.add(new_template)
            db.flush()

            first_version = models.TemplateVersions(
                template_id=new_template.id,
                version=1,
                fields_schema=fields_schema,
                file_path=file_path,
                original_filename=original_filename,
                created_by=current_user.id
            )

            db.add(first_version)
            db.commit()
            db.refresh(new_template)

            return new_template

        except Exception:
            db.rollback()
            StorageService.delete_quietly(file_path)
            raise

    @staticmethod
    def get_version_count(db: Session, template_id: int):
        return (
            db.query(func.count(models.TemplateVersions.id))
            .filter(
                models.TemplateVersions.template_id == template_id
            )
            .scalar()
        )

    @staticmethod
    def create_version(
        version_data: CreateTemplateVersion,
        file: UploadFile,
        template_id: int,
        db: Session,
        current_user: models.User
    ):
        template = TemplateService.get_template(template_id, db)

        if not template:
            raise HTTPException(
                status_code=404,
                detail="Template not found"
            )

        if template.is_archived:
            raise HTTPException(
                status_code=400,
                detail="Cannot create a version for an archived template"
            )

        file_path, original_filename, fields_schema = (
            TemplateService.save_docx_file(file)
        )

        try:
            current_version_count = TemplateService.get_version_count(
                db, template_id
            )

            new_version = models.TemplateVersions(
                template_id=template_id,
                version=current_version_count + 1,
                fields_schema=fields_schema,
                file_path=file_path,
                original_filename=original_filename,
                change_reason=version_data.change_reason,
                created_by=current_user.id
            )

            db.add(new_version)
            db.commit()
            db.refresh(new_version)

            return new_version

        except Exception:
            db.rollback()
            StorageService.delete_quietly(file_path)
            raise

    @staticmethod
    def get_latest_version(template_id: int, db: Session):
        return (
            db.query(models.TemplateVersions)
            .filter(
                models.TemplateVersions.template_id == template_id
            )
            .order_by(models.TemplateVersions.version.desc())
            .first()
        )

    @staticmethod
    def get_all_versions(template_id: int, db: Session):
        return (
            db.query(models.TemplateVersions)
            .filter(
                models.TemplateVersions.template_id == template_id
            )
            .order_by(models.TemplateVersions.version.desc())
            .all()
        )

    @staticmethod
    def get_template(template_id: int, db: Session):
        return (
            db.query(models.Template)
            .filter(models.Template.id == template_id)
            .first()
        )

    @staticmethod
    def archive_template(db_template: models.Template, db: Session):
        db_template.is_archived = True
        db.commit()
        db.refresh(db_template)
        return db_template

    @staticmethod
    def update_fields_schema(
        version_id: int,
        fields_data: UpdateFieldsSchema,
        db: Session
    ):
        template_version = db.query(models.TemplateVersions).filter(models.TemplateVersions.id == version_id).first()

        if not template_version:
            raise HTTPException(
                status_code=404,
                detail="Template version not found"
            )

        if not template_version.file_path:
            raise HTTPException(
                status_code=409,
                detail="This template version does not have an uploaded docx file."
            )

        try:
            template_bytes = StorageService.get_bytes(template_version.file_path)
        except StorageNotFound:
            raise HTTPException(status_code=404, detail="Original DOCX template file not found")

        try:
            extracted_fields = DocxService.extract_placeholders(
                io.BytesIO(template_bytes)
            )
        except Exception as e:
            raise HTTPException(
                status_code=400,
                detail="Could not read the original DOCX file."
            ) from e

        actual_names = { field["name"] for field in extracted_fields }

        submitted_fields = fields_data.fields_schema

        submitted_names = [ field.name for field in submitted_fields]

        if len(submitted_names) != len(set(submitted_names)):
            raise HTTPException(
                status_code=422,
                detail="Duplicate placehoders are not allowed."
            )
        submitted_name_set = set(submitted_names)
        missing_fields = actual_names - submitted_name_set
        extra_fields = submitted_name_set - actual_names

        if missing_fields or extra_fields:
            raise HTTPException(
                status_code=422,
                detail={
                    "message" : "Configured fields must match the docs placeholders",
                    "missing_fields": sorted(missing_fields),
                    "extra_fields": sorted(extra_fields)
                }
            )

        for field in submitted_fields:
            if field.type == "dropdown":
                if not field.options:
                    raise HTTPException(
                        status_code=422,
                        detail=f"Dropdown field '{field.name}' must have options"
                    )
            elif field.options is not None:
                raise HTTPException(
                    status_code=422,
                    detail=f"Field '{field.name}' cannot have dropdown options"
                )

        template_version.fields_schema = [field.model_dump(exclude_none=True) for field in submitted_fields]

        try:
            db.commit()
            db.refresh(template_version)
        except Exception:
            db.rollback()
            raise

        return template_version