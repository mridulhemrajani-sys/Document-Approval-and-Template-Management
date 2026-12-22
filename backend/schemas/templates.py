# from pydantic import BaseModel, ConfigDict
# from typing import List, Optional, Dict, Any

# class FieldsSchema(BaseModel):
#     name: str
#     label: str
#     type: str = "string"
#     required: bool

# TYPE_MAPPING: Dict[str, Any] = {
#     "string" : str,
#     "integer" : int,
#     "float" : float,
#     "boolean" : bool
# }

# class TemplatesResponse(BaseModel):
#     id: int
#     name: str
#     created_by: int

#     model_config=ConfigDict(from_attributes=True)

# class Template(BaseModel):
#     name: str
#     description: str
#     # created_by: int
#     # fields_schema: List[FieldsSchema]

# class TemplateVersionSchema(BaseModel):
#     id: int
#     version: int
#     fields_schema: List[FieldsSchema]

#     class Config:
#         from_attributes = True

# class FirstTemplateVersion(BaseModel):
#     # template_id: int
#     version: int
#     fields_schema: FieldsSchema
#     change_reason: str
#     # created_by: int

# class CreateTemplateVersion(BaseModel):
#     # version: int
#     # template_id: int
#     # fields_schema: List[FieldsSchema]
#     change_reason: str
#     # created_by: int

# class LatestTemplateResponse(BaseModel):
#     id: int
#     version: int
#     template_id:int
#     fields_schema:List[FieldsSchema]
#     change_reason: Optional[str] = None
#     created_by:int
#     model_config=ConfigDict(from_attributes=True)



from pydantic import BaseModel, ConfigDict, Field, field_validator
from typing import List, Optional, Literal, Dict, Any


TYPE_MAPPING: Dict[str, Any] = {
    "string" : str,
    "integer" : int,
    "float" : float,
    "boolean" : bool
}


SUPPORTED_FIELD_TYPES = {
    "string",
    "integer",
    "float",
    "boolean",
    "date",
    "dropdown"
}


class FieldsSchema(BaseModel):
    name: str
    label: str
    type: Literal[
        "string",
        "integer",
        "float",
        "boolean",
        "date",
        "dropdown"
    ] = "string"
    required: bool = True

    # Used only when type is dropdown
    options: Optional[List[str]] = None

    @field_validator("options")
    @classmethod
    def validate_options(cls, value):
        if value is not None:
            cleaned = [option.strip() for option in value]

            if any(not option for option in cleaned):
                raise ValueError("Dropdown options cannot be empty")

            if len(cleaned) != len(set(cleaned)):
                raise ValueError("Dropdown options must be unique")

            return cleaned

        return value


class UpdateFieldsSchema(BaseModel):
    fields_schema: List[FieldsSchema]


class TemplatesResponse(BaseModel):
    id: int
    name: str
    created_by: int

    model_config = ConfigDict(from_attributes=True)


class Template(BaseModel):
    name: str
    description: str


class CreateTemplateVersion(BaseModel):
    change_reason: Optional[str] = None


class TemplateVersionSchema(BaseModel):
    id: int
    version: int
    fields_schema: List[FieldsSchema]

    model_config = ConfigDict(from_attributes=True)


class LatestTemplateResponse(BaseModel):
    id: int
    version: int
    template_id: int
    fields_schema: List[FieldsSchema]
    change_reason: Optional[str] = None
    created_by: int

    model_config = ConfigDict(from_attributes=True)