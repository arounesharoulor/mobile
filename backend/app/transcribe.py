import base64
import httpx

from .config import Settings


class TranscriptionError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def transcribe_audio_bytes(
    settings: Settings,
    audio_bytes: bytes,
    filename: str,
    content_type: str,
) -> tuple[str, str]:
    """Transcribe audio bytes using Gemini or OpenAI Whisper without logging raw audio or keys."""
    if not audio_bytes or len(audio_bytes) < 512:
        raise TranscriptionError("Recording was empty or too short. Please try again or type your request.", 400)

    if settings.gemini_api_key:
        mime = content_type or "audio/mp4"
        if mime == "application/octet-stream":
            mime = "audio/mp4"
        b64_audio = base64.b64encode(audio_bytes).decode("ascii")
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent"
        )
        headers = {
            "x-goog-api-key": settings.gemini_api_key,
            "Content-Type": "application/json",
        }
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {
                            "text": (
                                "Transcribe the spoken request accurately into plain text. "
                                "Support English, Tamil, or Tanglish if spoken. Return ONLY the transcript text."
                            )
                        },
                        {"inlineData": {"mimeType": mime, "data": b64_audio}},
                    ],
                }
            ],
            "generationConfig": {"temperature": 0.0},
        }
        try:
            with httpx.Client(timeout=settings.llm_timeout_seconds) as client:
                resp = client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
            candidates = data.get("candidates") or []
            parts = (candidates[0].get("content") or {}).get("parts") or [] if candidates else []
            transcript = " ".join(p.get("text", "") for p in parts).strip()
            if not transcript:
                raise TranscriptionError("Could not detect speech in the recording.", 422)
            return transcript, "gemini"
        except TranscriptionError:
            raise
        except Exception as exc:
            raise TranscriptionError(f"Voice transcription failed ({type(exc).__name__}). Use text input or retry.", 502)

    if settings.openai_api_key:
        url = f"{settings.openai_base_url}/audio/transcriptions"
        headers = {"Authorization": f"Bearer {settings.openai_api_key}"}
        files = {"file": (filename or "recording.m4a", audio_bytes, content_type or "audio/mp4")}
        data = {"model": "whisper-1"}
        try:
            with httpx.Client(timeout=settings.llm_timeout_seconds) as client:
                resp = client.post(url, headers=headers, files=files, data=data)
                resp.raise_for_status()
                transcript = (resp.json().get("text") or "").strip()
            if not transcript:
                raise TranscriptionError("Could not detect speech in the recording.", 422)
            return transcript, "whisper-1"
        except TranscriptionError:
            raise
        except Exception as exc:
            raise TranscriptionError(f"Voice transcription failed ({type(exc).__name__}). Use text input or retry.", 502)

    raise TranscriptionError(
        "No server-side speech-to-text API key configured (GEMINI_API_KEY or OPENAI_API_KEY). Please type your request below.",
        503,
    )
