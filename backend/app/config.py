from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    anthropic_api_key: str = ""
    claude_code_oauth_token: str = ""  # your own Claude plan; only the Claude Agent SDK accepts it
    anthropic_base_url: str = ""  # tests point this at a scripted stand-in
    tavily_api_key: str = ""
    model: str = "claude-opus-5-6"
    fallback_model: str = "claude-opus-5-5"

    database_url: str = "postgresql://agent:agent@127.0.0.1:5433/agent"
    data_dir: Path = Path("/tmp/dual-harness-agent")
    web_dir: Path = Path("../web/dist")

    max_turns: int = 25
    max_budget_usd: float = 1.0
    turn_timeout_s: int = 300
    max_upload_bytes: int = 20 * 1024 * 1024


settings = Settings()
