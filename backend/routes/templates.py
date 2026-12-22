from fastapi import APIRouter, Depends, UploadFile, File, Form
from sqlalchemy.orm import Session
from typing import List

import models

from schemas.templates import (
    Template,
    LatestTemplateResponse,
    TemplatesResponse, UpdateFieldsSchema, CreateTemplateVersion
)

from security.jwt import get_current_user
from security.role_check import RoleChecker
from models.users import UserRoles
from db import get_db
from services.template_service import TemplateService


templates_router = APIRouter(tags=["Templates"])


@templates_router.get(
    "/templates",
    response_model=List[TemplatesResponse]
)
def get_unarchived_templates(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
        RoleChecker([UserRoles.AUTHOR, UserRoles.ADMIN])
    )
):
    templates = (
        db.query(models.Template)
        .filter(models.Template.is_archived == False)
        .all()
    )

    return templates


# Create a template and its first DOCX version
@templates_router.post("/templates")
def create_new_template(
    name: str = Form(...),
    description: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
        RoleChecker([UserRoles.ADMIN])
    )
):
    template_data = Template(
        name=name,
        description=description
    )

    return TemplateService.create_new_template(
        template_data,
        file,
        db,
        current_user
    )


# Upload a new DOCX version of an existing template
@templates_router.post("/template/{id}")
def create_new_version(
    id: int,
    file: UploadFile = File(...),
    change_reason: str = Form(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
        RoleChecker([UserRoles.ADMIN])
    )
):
    version_data = CreateTemplateVersion(
        change_reason=change_reason
    )

    return TemplateService.create_version(
        version_data,
        file,
        id,
        db,
        current_user
    )


@templates_router.get(
    "/template/latest/{template_id}",
    response_model=LatestTemplateResponse
)
def get_latest_template(
    template_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    template = TemplateService.get_latest_version(template_id, db)

    if not template:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Template version not found")

    return template


@templates_router.get(
    "/template/versions/{template_id}",
    response_model=List[LatestTemplateResponse]
)
def get_all_versions(
    template_id: int,
    db: Session = Depends(get_db)
):
    return TemplateService.get_all_versions(template_id, db)


@templates_router.patch("/template/archive/{template_id}")
def archive_template(
    template_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
        RoleChecker([UserRoles.ADMIN])
    )
):
    db_template = TemplateService.get_template(template_id, db)

    if not db_template:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Template not found")

    return TemplateService.archive_template(db_template, db)


@templates_router.get(
    "/template/version/{version_id}",
    response_model=LatestTemplateResponse
)
def get_template_version(
    version_id: int,
    db: Session = Depends(get_db)
):
    template = (
        db.query(models.TemplateVersions)
        .filter(models.TemplateVersions.id == version_id)
        .first()
    )

    if not template:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Template version not found")

    return template

@templates_router.patch(
    "/template/version/{version_id}/fields",
    response_model=LatestTemplateResponse
)
def update_template_field(
    version_id: int,
    fields_data: UpdateFieldsSchema,
    db: Session = Depends(get_db),
    current_user : models.User = Depends(
        RoleChecker([UserRoles.ADMIN])
    )
):
    return TemplateService.update_fields_schema(
        version_id, fields_data, db
    )
