"""Application configuration using Pydantic Settings."""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: Literal["development", "test", "staging", "production"] = "development"
    app_name: str = "SENTINEL API"
    api_v1_prefix: str = "/api/v1"
    log_level: str = "INFO"

    cors_allowed_origins: str = "http://localhost:3000"

    # Data backend mode: "supabase" in production, "memory" for local/test runs without live DB
    data_backend: Literal["memory", "supabase"] = "memory"

    # Supabase
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwks_url: str = ""
    supabase_jwt_secret: str = ""
    supabase_jwt_audience: str = "authenticated"
    supabase_jwt_issuer: str = ""

    # AI providers
    llm_provider: Literal["openai", "gemini", "groq", "mock"] = "mock"
    llm_api_key: str = ""
    llm_model: str = "gemini-2.5-flash"
    llm_timeout_seconds: int = 20

    hf_provider_mode: Literal["hf_api", "local", "mock"] = "mock"
    hf_api_token: str = ""
    hf_embedding_model: str = "intfloat/multilingual-e5-small"
    hf_classifier_model: str = "facebook/bart-large-mnli"
    embedding_dimension: int = 384

    # External Threat Intelligence (public-apis: URLhaus, Shodan InternetDB, optional VT/GSB)
    enable_external_threat_intel: bool = False
    threat_intel_timeout_seconds: float = 4.0
    virustotal_api_key: str = ""
    google_safe_browsing_api_key: str = ""

    # Security & limits
    conversation_encryption_key: str = ""
    ws_ticket_ttl_seconds: int = Field(default=30, ge=5, le=120)
    rate_limit_requests_per_minute: int = Field(default=60, ge=1)
    analyse_rate_limit_per_minute: int = Field(default=20, ge=1)
    analyse_rate_limit_per_day: int = Field(default=200, ge=1)
    abuse_max_distinct_targets_per_hour: int = Field(default=15, ge=1)
    max_request_body_bytes: int = Field(default=1_048_576, ge=1024)
    max_evidence_upload_bytes: int = Field(default=5_242_880, ge=1024)
    default_retention_days: int = Field(default=30, ge=1, le=365)

    # Owner usage notifications (Resend API preferred on Render; SMTP fallback supported)
    notify_email_to: str = ""
    notify_email_from: str = "SENTINEL Metrics <onboarding@resend.dev>"
    resend_api_key: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_allowed_origins.split(",") if origin.strip()]

    @property
    def effective_jwks_url(self) -> str:
        if self.supabase_jwks_url:
            return self.supabase_jwks_url
        if self.supabase_url:
            return f"{self.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
        return ""

    @property
    def effective_jwt_issuer(self) -> str:
        if self.supabase_jwt_issuer:
            return self.supabase_jwt_issuer
        if self.supabase_url:
            return f"{self.supabase_url.rstrip('/')}/auth/v1"
        return ""


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
