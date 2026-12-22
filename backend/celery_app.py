import os

from celery import Celery
from dotenv import load_dotenv

load_dotenv()

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

celery_app = Celery(
    "docgen",
    broker=REDIS_URL,
    include=["tasks.bulk_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    # Progress lives in the database, so no result backend is needed
    task_ignore_result=True,
    # If the worker dies mid-batch the task is redelivered and resumes
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    broker_connection_retry_on_startup=True,
    timezone="UTC",
)
