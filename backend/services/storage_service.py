import logging
import os
import re
import threading
from urllib.parse import quote
from uuid import uuid4

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from dotenv import load_dotenv
from fastapi import HTTPException
from fastapi.responses import StreamingResponse

load_dotenv()

# boto3 >= 1.36 adds request/response checksums that many S3-compatible servers
# reject. Only use them when an operation requires it. These are environment
# settings so an older boto3 simply ignores them instead of failing.
os.environ.setdefault("AWS_REQUEST_CHECKSUM_CALCULATION", "when_required")
os.environ.setdefault("AWS_RESPONSE_CHECKSUM_VALIDATION", "when_required")

logger = logging.getLogger(__name__)

DOCX_CONTENT_TYPE = (
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
)

_NOT_FOUND_CODES = {"NoSuchKey", "NotFound", "404"}
_NO_BUCKET_CODES = {"NoSuchBucket", "NotFound", "404"}
_BUCKET_EXISTS_CODES = {"BucketAlreadyOwnedByYou", "BucketAlreadyExists"}


class StorageUnavailable(Exception):
    """The storage server cannot be reached or is misconfigured."""


class StorageNotFound(FileNotFoundError):
    """The requested object does not exist."""


def _error_code(exc: ClientError) -> str:
    return str(exc.response.get("Error", {}).get("Code", ""))


def _translate(exc: Exception, key: str) -> Exception:
    if isinstance(exc, ClientError) and _error_code(exc) in _NOT_FOUND_CODES:
        return StorageNotFound(f"Stored file not found: {key}")

    logger.error("Storage error for %s: %s", key, exc)
    return StorageUnavailable("File storage is unavailable.")


def content_disposition(filename: str) -> str:
    """Download header that is safe for any title, including non-ASCII ones."""
    cleaned = re.sub(r"[\x00-\x1f\x7f]", " ", filename).strip() or "download"
    fallback = re.sub(r'[^\x20-\x7e]|["\\]', "_", cleaned)

    return (
        f'attachment; filename="{fallback}"; '
        f"filename*=UTF-8''{quote(cleaned, safe='')}"
    )


def _iter_body(body, chunk_size: int = 64 * 1024):
    try:
        yield from body.iter_chunks(chunk_size)
    finally:
        body.close()


class StorageService:
    TEMPLATE_PREFIX = "templates"
    DOCUMENT_PREFIX = "documents"

    _client = None
    _lock = threading.Lock()

    @staticmethod
    def bucket() -> str:
        return os.getenv("S3_BUCKET", "docgen")

    @classmethod
    def client(cls):
        """One shared client per process, created on first use."""
        if cls._client is not None:
            return cls._client

        with cls._lock:
            if cls._client is not None:
                return cls._client

            access_key = os.getenv("S3_ACCESS_KEY")
            secret_key = os.getenv("S3_SECRET_KEY")

            if not access_key or not secret_key:
                logger.error("S3_ACCESS_KEY and S3_SECRET_KEY must be set")
                raise StorageUnavailable("File storage is not configured.")

            region = os.getenv("S3_REGION", "us-east-1")

            client = boto3.client(
                "s3",
                endpoint_url=os.getenv("S3_ENDPOINT_URL", "http://localhost:9000"),
                aws_access_key_id=access_key,
                aws_secret_access_key=secret_key,
                region_name=region,
                config=Config(
                    signature_version="s3v4",
                    # RustFS serves path-style addresses
                    s3={"addressing_style": "path"},
                    retries={"max_attempts": 2, "mode": "standard"},
                    connect_timeout=3,
                    read_timeout=60,
                ),
            )

            cls._ensure_bucket(client, region)
            cls._client = client

        return cls._client

    @classmethod
    def _ensure_bucket(cls, client, region: str):
        bucket = cls.bucket()

        try:
            client.head_bucket(Bucket=bucket)
            return
        except ClientError as exc:
            if _error_code(exc) not in _NO_BUCKET_CODES:
                logger.error("Cannot access bucket %s: %s", bucket, exc)
                raise StorageUnavailable("File storage is unavailable.") from exc
        except BotoCoreError as exc:
            logger.error("Cannot reach file storage: %s", exc)
            raise StorageUnavailable("File storage is unavailable.") from exc

        try:
            if region == "us-east-1":
                client.create_bucket(Bucket=bucket)
            else:
                client.create_bucket(
                    Bucket=bucket,
                    CreateBucketConfiguration={"LocationConstraint": region},
                )
            logger.info("Created bucket %s", bucket)
        except ClientError as exc:
            # Another process may have created it a moment ago
            if _error_code(exc) not in _BUCKET_EXISTS_CODES:
                logger.error("Cannot create bucket %s: %s", bucket, exc)
                raise StorageUnavailable("File storage is unavailable.") from exc
        except BotoCoreError as exc:
            logger.error("Cannot reach file storage: %s", exc)
            raise StorageUnavailable("File storage is unavailable.") from exc

    # ------------------------------------------------------------------
    # Keys
    # ------------------------------------------------------------------

    @staticmethod
    def new_key(prefix: str, name_prefix: str = "") -> str:
        return f"{prefix}/{name_prefix}{uuid4().hex}.docx"

    # ------------------------------------------------------------------
    # Operations
    # ------------------------------------------------------------------

    @classmethod
    def put_bytes(
        cls, key: str, data: bytes, content_type: str = DOCX_CONTENT_TYPE
    ) -> None:
        client = cls.client()

        try:
            client.put_object(
                Bucket=cls.bucket(),
                Key=key,
                Body=data,
                ContentType=content_type,
            )
        except (BotoCoreError, ClientError) as exc:
            raise _translate(exc, key) from exc

    @classmethod
    def _get_object(cls, key: str):
        client = cls.client()

        try:
            return client.get_object(Bucket=cls.bucket(), Key=key)
        except (BotoCoreError, ClientError) as exc:
            raise _translate(exc, key) from exc

    @classmethod
    def get_bytes(cls, key: str) -> bytes:
        response = cls._get_object(key)

        try:
            return response["Body"].read()
        except (BotoCoreError, ClientError) as exc:
            raise _translate(exc, key) from exc
        finally:
            response["Body"].close()

    @classmethod
    def exists(cls, key: str) -> bool:
        client = cls.client()

        try:
            client.head_object(Bucket=cls.bucket(), Key=key)
            return True
        except ClientError as exc:
            if _error_code(exc) in _NOT_FOUND_CODES:
                return False
            raise _translate(exc, key) from exc
        except BotoCoreError as exc:
            raise _translate(exc, key) from exc

    @classmethod
    def delete(cls, key: str) -> None:
        """Deleting a key that does not exist is not an error."""
        client = cls.client()

        try:
            client.delete_object(Bucket=cls.bucket(), Key=key)
        except (BotoCoreError, ClientError) as exc:
            raise _translate(exc, key) from exc

    @classmethod
    def delete_quietly(cls, key: str | None) -> None:
        """For cleanup paths, where a failed delete must not hide the real error."""
        if not key:
            return

        try:
            cls.delete(key)
        except Exception:
            logger.warning("Could not delete stored file %s", key, exc_info=True)

    @classmethod
    def as_download(
        cls,
        key: str,
        filename: str,
        media_type: str = DOCX_CONTENT_TYPE,
    ) -> StreamingResponse:
        """Stream an object to the browser. 404 if it is missing."""
        try:
            response = cls._get_object(key)
        except StorageNotFound:
            raise HTTPException(
                status_code=404, detail="Generated document file not found."
            )

        headers = {"Content-Disposition": content_disposition(filename)}

        length = response.get("ContentLength")
        if length is not None:
            headers["Content-Length"] = str(length)

        return StreamingResponse(
            _iter_body(response["Body"]),
            media_type=media_type,
            headers=headers,
        )
