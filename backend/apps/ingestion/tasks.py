from celery import shared_task
from apps.ingestion.services import PipelineEngine

@shared_task(name="apps.ingestion.tasks.process_upload_session_task")
def process_upload_session_task(session_id):
    """
    Asynchronously run the ETL parsing, validation, normalization, 
    and emissions calculation pipeline for an uploaded file.
    """
    PipelineEngine.run_ingestion(session_id)
    return f"Completed processing upload session {session_id}"
