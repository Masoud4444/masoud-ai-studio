from datetime import datetime
from typing import Annotated, Any
from pydantic import BaseModel, ConfigDict, Field, field_validator


ContextLine = Annotated[str, Field(min_length=1, max_length=500)]


class ProjectContext(BaseModel):
    """Validated, project-wide creative context shared by Studio workspaces."""

    model_config = ConfigDict(extra="forbid")

    objective: str = Field(default="", max_length=2000)
    target_audience: str = Field(default="", max_length=1000)
    format: str = Field(default="", max_length=80)
    genre: str = Field(default="", max_length=120)
    language: str = Field(default="", max_length=80)
    tone: str = Field(default="", max_length=500)
    visual_direction: str = Field(default="", max_length=1000)
    constraints: list[ContextLine] = Field(default_factory=list, max_length=20)
    success_criteria: list[ContextLine] = Field(default_factory=list, max_length=20)
    reference_notes: str = Field(default="", max_length=2000)

    @field_validator("constraints", "success_criteria")
    @classmethod
    def trim_context_lines(cls, values: list[str]) -> list[str]:
        cleaned = [value.strip() for value in values]
        if any(not value for value in cleaned):
            raise ValueError("Context list items cannot be blank")
        return cleaned


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    slug: str | None = Field(default=None, min_length=1, max_length=170)
    description: str | None = Field(default=None, max_length=10000)
    project_type: str = Field(default="custom", min_length=1, max_length=50)
    settings: dict[str, Any] = Field(default_factory=dict)
    metadata: dict[str, Any] = Field(default_factory=dict)
    context: ProjectContext = Field(default_factory=ProjectContext)

    @field_validator("name", mode="before")
    @classmethod
    def normalize_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value


class ProjectUpdate(BaseModel):
    expected_version: int = Field(ge=1)
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=10000)
    project_type: str | None = Field(default=None, min_length=1, max_length=50)
    settings: dict[str, Any] | None = None
    metadata: dict[str, Any] | None = None
    context: ProjectContext | None = None

    @field_validator("name", mode="before")
    @classmethod
    def normalize_name(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value


class ProjectStatusChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    expected_version: int = Field(ge=1)


class ProjectRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    slug: str
    name: str
    description: str | None
    project_type: str
    status: str
    settings: dict[str, Any]
    metadata: dict[str, Any]
    context: ProjectContext
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None
    version: int


class ProjectPage(BaseModel):
    items: list[ProjectRead]
    total: int
    limit: int
    offset: int
