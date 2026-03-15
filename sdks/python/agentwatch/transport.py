import time
import httpx
from typing import Any


class Transport:
    """Async HTTP transport with retry for the AgentWatch API."""

    def __init__(self, api_url: str, publishable_key: str):
        self.api_url = api_url.rstrip("/")
        self.publishable_key = publishable_key
        self._client = httpx.Client(
            base_url=self.api_url,
            headers={
                "Authorization": f"Bearer {publishable_key}",
                "Content-Type": "application/json",
            },
            timeout=30.0,
        )

    def post(self, path: str, data: dict[str, Any], retries: int = 3) -> dict[str, Any]:
        """POST with exponential backoff retry."""
        last_error = None
        for attempt in range(retries):
            try:
                response = self._client.post(path, json=data)
                response.raise_for_status()
                return response.json()
            except (httpx.HTTPError, httpx.TransportError) as e:
                last_error = e
                if attempt < retries - 1:
                    time.sleep(min(2**attempt * 0.5, 5))
        raise last_error  # type: ignore

    def patch(self, path: str, data: dict[str, Any]) -> dict[str, Any]:
        """PATCH request."""
        response = self._client.patch(path, json=data)
        response.raise_for_status()
        return response.json()

    def get(self, path: str, params: dict[str, str] | None = None) -> dict[str, Any]:
        """GET request."""
        response = self._client.get(path, params=params)
        response.raise_for_status()
        return response.json()

    def close(self):
        self._client.close()
