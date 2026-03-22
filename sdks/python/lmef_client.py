sdks/python/lmef_client.py
"""
LMEF Python SDK Client

Provides a LmefClient class for interacting with the LMEF Public API v1.
Supports profile creation and retrieval using API key authentication.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any, Dict, Optional
from urllib.parse import urljoin


class LmefApiError(Exception):
    """Raised when the LMEF API returns an error response."""

    def __init__(self, status_code: int, message: str, details: Optional[Any] = None) -> None:
        self.status_code = status_code
        self.message = message
        self.details = details
        super().__init__(f"LMEF API Error {status_code}: {message}")


class LmefValidationError(LmefApiError):
    """Raised when the API returns a 422 Unprocessable Entity response."""

    def __init__(self, message: str, details: Any) -> None:
        super().__init__(422, message, details)


class LmefNotFoundError(LmefApiError):
    """Raised when the API returns a 404 Not Found response."""

    def __init__(self, message: str = "Profile not found") -> None:
        super().__init__(404, message)


class LmefAuthenticationError(LmefApiError):
    """Raised when the API returns a 401 Unauthorized response."""

    def __init__(self, message: str = "Invalid or missing API key") -> None:
        super().__init__(401, message)


class LmefRateLimitError(LmefApiError):
    """Raised when the API returns a 429 Too Many Requests response."""

    def __init__(self, message: str = "Rate limit exceeded") -> None:
        super().__init__(429, message)


class LmefClient:
    """
    Client for the LMEF Public API v1.

    Usage:
        client = LmefClient(api_key="lmef_your_api_key_here")

        # Create a profile
        profile = client.create_profile(
            factual_profile={"name": "Alice", "age": 30},
            reasoning_style={"style": "analytical"},
        )

        # Retrieve a profile
        profile = client.get_profile(profile_id="some-uuid")
    """

    DEFAULT_BASE_URL = "http://localhost:3000"
    DEFAULT_API_VERSION = "v1"
    DEFAULT_TIMEOUT = 30  # seconds

    def __init__(
        self,
        api_key: str,
        base_url: Optional[str] = None,
        api_version: Optional[str] = None,
        timeout: int = DEFAULT_TIMEOUT,
    ) -> None:
        """
        Initialize the LMEF client.

        Args:
            api_key: Your LMEF API key (starts with "lmef_").
            base_url: Base URL of the LMEF API server. Defaults to http://localhost:3000.
            api_version: API version to use. Defaults to "v1".
            timeout: Request timeout in seconds. Defaults to 30.
        """
        if not api_key:
            raise ValueError("api_key must be a non-empty string")

        self.api_key = api_key
        self.base_url = (base_url or self.DEFAULT_BASE_URL).rstrip("/")
        self.api_version = api_version or self.DEFAULT_API_VERSION
        self.timeout = timeout

        self._profiles_base = f"{self.base_url}/api/public/{self.api_version}/profiles"

    # ------------------------------------------------------------------
    # Public methods
    # ------------------------------------------------------------------

    def create_profile(
        self,
        factual_profile: Optional[Dict[str, Any]] = None,
        reasoning_style: Optional[Dict[str, Any]] = None,
        communication_profile: Optional[Dict[str, Any]] = None,
        knowledge_graph: Optional[Dict[str, Any]] = None,
        emotional_fingerprint: Optional[Dict[str, Any]] = None,
        privacy_metadata: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Create a new LMEF profile.

        Args:
            factual_profile: Factual attributes of the profile (optional).
            reasoning_style: Reasoning style configuration (optional).
            communication_profile: Communication preferences (optional).
            knowledge_graph: Knowledge graph data (optional).
            emotional_fingerprint: Emotional fingerprint data (optional).
            privacy_metadata: Privacy settings and metadata (optional).

        Returns:
            The created profile as a dictionary.

        Raises:
            LmefAuthenticationError: If the API key is invalid or missing.
            LmefValidationError: If the request body fails validation.
            LmefRateLimitError: If the rate limit has been exceeded.
            LmefApiError: For other API errors.
        """
        payload: Dict[str, Any] = {}

        if factual_profile is not None:
            payload["factual_profile"] = factual_profile
        if reasoning_style is not None:
            payload["reasoning_style"] = reasoning_style
        if communication_profile is not None:
            payload["communication_profile"] = communication_profile
        if knowledge_graph is not None:
            payload["knowledge_graph"] = knowledge_graph
        if emotional_fingerprint is not None:
            payload["emotional_fingerprint"] = emotional_fingerprint
        if privacy_metadata is not None:
            payload["privacy_metadata"] = privacy_metadata

        response = self._request("POST", self._profiles_base, body=payload)
        return response.get("data", response)

    def get_profile(self, profile_id: str) -> Dict[str, Any]:
        """
        Retrieve a profile by its ID.

        Args:
            profile_id: The UUID of the profile to retrieve.

        Returns:
            The profile as a dictionary.

        Raises:
            LmefAuthenticationError: If the API key is invalid or missing.
            LmefNotFoundError: If the profile does not exist or is not owned by the API key owner.
            LmefRateLimitError: If the rate limit has been exceeded.
            LmefApiError: For other API errors.
        """
        if not profile_id:
            raise ValueError("profile_id must be a non-empty string")

        url = f"{self._profiles_base}/{profile_id}"
        response = self._request("GET", url)
        return response.get("data", response)

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _build_headers(self) -> Dict[str, str]:
        """Build the HTTP headers for an API request."""
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": f"lmef-python-sdk/1.0.0",
        }

    def _request(
        self,
        method: str,
        url: str,
        body: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Perform an HTTP request to the LMEF API.

        Args:
            method: HTTP method (GET, POST, DELETE, etc.).
            url: Full URL to request.
            body: Optional JSON-serializable request body.

        Returns:
            Parsed JSON response as a dictionary.

        Raises:
            LmefApiError subclasses based on HTTP status codes.
        """
        headers = self._build_headers()
        encoded_body: Optional[bytes] = None

        if body is not None:
            encoded_body = json.dumps(body, default=str).encode("utf-8")

        request = urllib.request.Request(
            url=url,
            data=encoded_body,
            headers=headers,
            method=method,
        )

        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                raw = response.read()
                return self._parse_response(response.status, raw)
        except urllib.error.HTTPError as exc:
            raw = exc.read()
            return self._handle_http_error(exc.code, raw)
        except urllib.error.URLError as exc:
            raise LmefApiError(0, f"Network error: {exc.reason}") from exc

    def _parse_response(self, status_code: int, raw: bytes) -> Dict[str, Any]:
        """Parse a successful HTTP response body."""
        if not raw:
            return {}

        try:
            data = json.loads(raw.decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise LmefApiError(
                status_code,
                f"Failed to parse API response as JSON: {exc}",
            ) from exc

        if not isinstance(data, dict):
            # Wrap non-dict responses
            return {"data": data}

        return data

    def _handle_http_error(self, status_code: int, raw: bytes) -> Dict[str, Any]:
        """
        Parse an HTTP error response and raise the appropriate exception.

        Never returns — always raises.
        """
        message = "Unknown error"
        details = None

        if raw:
            try:
                error_body = json.loads(raw.decode("utf-8"))
                if isinstance(error_body, dict):
                    message = error_body.get("error", message)
                    details = error_body.get("details")
            except (json.JSONDecodeError, UnicodeDecodeError):
                # Use the raw text as the message if it isn't JSON
                try:
                    message = raw.decode("utf-8")
                except UnicodeDecodeError:
                    message = repr(raw)

        if status_code == 401:
            raise LmefAuthenticationError(message)
        elif status_code == 403:
            raise LmefApiError(403, message or "Forbidden")
        elif status_code == 404:
            raise LmefNotFoundError(message)
        elif status_code == 422:
            raise LmefValidationError(message, details)
        elif status_code == 429:
            raise LmefRateLimitError(message)
        else:
            raise LmefApiError(status_code, message, details)

    # ------------------------------------------------------------------
    # Dunder helpers
    # ------------------------------------------------------------------

    def __repr__(self) -> str:
        prefix = self.api_key[:8] if len(self.api_key) >= 8 else self.api_key
        return (
            f"LmefClient("
            f"api_key='{prefix}...', "
            f"base_url='{self.base_url}', "
            f"api_version='{self.api_version}')"
        )