import re
from docx import Document


PLACEHOLDER_PATTERN = re.compile(
    r"\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}"
)


class DocxService:

    @staticmethod
    def extract_placeholders(file_path: str):
        document = Document(file_path)
        placeholders = set()

        def extract_from_paragraphs(paragraphs):
            for paragraph in paragraphs:
                matches = PLACEHOLDER_PATTERN.findall(paragraph.text)
                placeholders.update(matches)

        def extract_from_table(table):
            for row in table.rows:
                for cell in row.cells:
                    extract_from_paragraphs(cell.paragraphs)

                    for nested_table in cell.tables:
                        extract_from_table(nested_table)

        # Main document paragraphs
        extract_from_paragraphs(document.paragraphs)

        # Main document tables
        for table in document.tables:
            extract_from_table(table)

        # Headers and footers
        for section in document.sections:
            extract_from_paragraphs(section.header.paragraphs)
            extract_from_paragraphs(section.footer.paragraphs)

            for table in section.header.tables:
                extract_from_table(table)

            for table in section.footer.tables:
                extract_from_table(table)

        # Convert placeholders into the existing fields_schema format
        fields_schema = []

        for name in sorted(placeholders):
            label = name.replace("_", " ").title()

            fields_schema.append({
                "name": name,
                "label": label,
                "type": "string",
                "required": True
            })

        return fields_schema