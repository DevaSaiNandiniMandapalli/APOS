"""Typed conversion errors returned to the APOS UI."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(slots=True)
class ConversionWarning:
    code: str
    message: str


@dataclass(slots=True)
class ConversionError(Exception):
    code: str
    message: str
    status_code: int = 422
    warnings: list[ConversionWarning] = field(default_factory=list)

    def __str__(self) -> str:  # pragma: no cover - trivial
        return self.message

    def as_detail(self) -> dict:
        return {
            "code": self.code,
            "message": self.message,
            "warnings": [
                {"code": warning.code, "message": warning.message}
                for warning in self.warnings
            ],
        }


@dataclass(slots=True)
class ConversionResult:
    summary: dict
    warnings: list[ConversionWarning] = field(default_factory=list)
