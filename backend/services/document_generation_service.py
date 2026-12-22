import io

from docxtpl import DocxTemplate

from services.storage_service import DOCX_CONTENT_TYPE, StorageService


class DocumentGenerationService:

    @staticmethod
    def generate_document(
        template_file_path: str,
        fields: dict,
        template_bytes: bytes | None = None,
    ) -> str:
        """Fill a template with `fields` and store the result.

        `template_file_path` is the template's storage key. When many documents
        are made from one template (bulk), download it once and pass it as
        `template_bytes` so it is not fetched again for every document.

        Returns the storage key of the new document.
        """
        if template_bytes is None:
            # Raises StorageNotFound (a FileNotFoundError) if it is missing
            template_bytes = StorageService.get_bytes(template_file_path)

        doc = DocxTemplate(io.BytesIO(template_bytes))

        # Replace placeholders with the submitted values.
        # autoescape keeps characters such as & and < from corrupting the XML.
        doc.render(fields, autoescape=True)

        output = io.BytesIO()
        doc.save(output)

        key = StorageService.new_key(StorageService.DOCUMENT_PREFIX, "document_")
        StorageService.put_bytes(key, output.getvalue(), DOCX_CONTENT_TYPE)

        return key

    @staticmethod
    def delete_generated_document(file_path: str):
        StorageService.delete_quietly(file_path)
