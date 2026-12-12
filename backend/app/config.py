"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "CarbonShift API"
    app_version: str = "1.1.0"
    database_url: str = "sqlite:///./carbonshift.db"
    cors_origins: str = (
        "http://localhost:3000,"
        "http://127.0.0.1:3000,"
        "http://localhost:5173,"
        "http://127.0.0.1:5173,"
        "http://127.0.0.1:5500,"
        "http://localhost:5500"
    )
    # India Energy Atlas (energymap.in)
    energymap_api_key: str = ""
    energymap_state: str = ""  # Set e.g. 'karnataka' on Institutional/Growth/Enterprise tier
    # Electricity Maps / WattTime
    electricity_maps_api_key: str = ""
    electricity_maps_zone: str = "IN-SO"
    watttime_username: str = ""
    watttime_password: str = ""
    # Live Karnataka (Bengaluru) ambient temperature via Open-Meteo (free, no key)
    open_meteo_enabled: bool = True
    open_meteo_lat: float = 12.9716
    open_meteo_lon: float = 77.5946
    live_cache_ttl_seconds: int = 3600

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
