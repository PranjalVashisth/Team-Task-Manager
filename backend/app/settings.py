from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    DATABASE_URL: str
    JWT_SECRET: str
    CORS_ORIGIN: str | None = None
    PORT: int = 8080
    ENV: str = "development"


settings = Settings()

