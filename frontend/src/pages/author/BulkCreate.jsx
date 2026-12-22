import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, FileSpreadsheet, RefreshCw, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { IssuesTable } from "@/components/bulk/BulkParts";
import { triggerDownload } from "@/lib/bulkUI";
import { useTemplates, useLatestTemplate } from "@/hooks/useTemplates";
import { useUploadBulk } from "@/hooks/useBulk";

const MAX_ROWS = 100;

// Step 1 of a bulk run: template, title pattern and file.
// A successful upload opens the batch page, which shows the preview.
export default function BulkCreate() {
  const navigate = useNavigate();

  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [titlePattern, setTitlePattern] = useState("");
  const [file, setFile] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [uploadIssues, setUploadIssues] = useState([]);

  const templatesQuery = useTemplates();
  // Focus refetching is off so a version change can't swap the fields mid-upload.
  const latestQuery = useLatestTemplate(selectedTemplateId, {
    refetchOnWindowFocus: false,
  });
  const uploadMutation = useUploadBulk();

  const templates = templatesQuery.data ?? [];
  const templateVersion = selectedTemplateId ? latestQuery.data : null;
  const loadingSchema = Boolean(selectedTemplateId) && latestQuery.isPending;
  const fields = templateVersion?.fields_schema ?? [];

  const loadError =
    templatesQuery.error?.message || latestQuery.error?.message || "";

  const canValidate =
    Boolean(templateVersion) &&
    titlePattern.trim() !== "" &&
    file !== null &&
    !uploadMutation.isPending;

  function handleTemplateChange(templateId) {
    setSelectedTemplateId(templateId);
    // The pattern refers to the old template's fields
    setTitlePattern("");
    setFile(null);
    setFileInputKey((key) => key + 1);
    setUploadIssues([]);
    uploadMutation.reset();
  }

  function insertField(name) {
    setTitlePattern((pattern) => `${pattern}{{ ${name} }}`);
  }

  function downloadSample() {
    const header = fields.map((field) => field.name).join(",");
    const blob = new Blob([`${header}\n`], { type: "text/csv;charset=utf-8" });
    const templateName =
      templates.find((template) => String(template.id) === selectedTemplateId)
        ?.name ?? "template";
    const safeName = templateName.replace(/[^a-z0-9]+/gi, "-").toLowerCase();

    triggerDownload(blob, `${safeName}-sample.csv`);
  }

  function handleValidate(event) {
    event.preventDefault();
    if (!canValidate) return;

    setUploadIssues([]);
    uploadMutation.reset();

    uploadMutation.mutate(
      {
        templateVersionId: templateVersion.id,
        file,
        titlePattern: titlePattern.trim(),
      },
      {
        onSuccess: (data) =>
          // The batch page shows the preview and keeps working after a refresh
          navigate(`/author/bulk/${data.batch_id}`, {
            state: { ignoredColumns: data.ignored_columns },
          }),
        onError: (error) => {
          // "No valid rows" comes with the row-level reasons
          setUploadIssues(error.detail?.validation_errors ?? []);
        },
      },
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            New Bulk Batch
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate up to {MAX_ROWS} documents from a CSV or Excel file.
          </p>
        </div>

        <Button variant="ghost" onClick={() => navigate("/author/bulk")}>
          <ArrowLeft className="mr-2 size-4" />
          All batches
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Choose a template and upload your data</CardTitle>
          <CardDescription>
            Each row of the file becomes one draft document.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleValidate} className="space-y-6">
            {templatesQuery.isPending ? (
              <p className="text-sm text-muted-foreground">
                Loading templates...
              </p>
            ) : templates.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No templates are currently available.
              </p>
            ) : (
              <Select
                value={selectedTemplateId}
                onValueChange={handleTemplateChange}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a template" />
                </SelectTrigger>

                <SelectContent>
                  {templates.map((template) => (
                    <SelectItem key={template.id} value={String(template.id)}>
                      {template.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {loadingSchema && (
              <p className="text-sm text-muted-foreground">
                Loading template fields...
              </p>
            )}

            {templateVersion && !loadingSchema && (
              <>
                <div className="space-y-3 rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">
                        Columns your file needs
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Using version {templateVersion.version}. Headers must
                        match these names (capital letters don't matter).
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={downloadSample}
                    >
                      <FileSpreadsheet className="mr-2 size-4" />
                      Sample CSV
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {fields.map((field) => (
                      <span
                        key={field.name}
                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2 py-1 text-xs"
                      >
                        <code>{field.name}</code>
                        <span className="text-muted-foreground">
                          {field.type}
                          {field.required ? ", required" : ", optional"}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="title-pattern">Document title pattern</Label>
                  <Input
                    id="title-pattern"
                    value={titlePattern}
                    onChange={(event) => setTitlePattern(event.target.value)}
                    placeholder={
                      fields[0]
                        ? `Letter for {{ ${fields[0].name} }}`
                        : "Document title"
                    }
                  />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      Insert a field (a row fails if that value is empty):
                    </span>
                    {fields.map((field) => (
                      <button
                        key={field.name}
                        type="button"
                        onClick={() => insertField(field.name)}
                        className="rounded border border-border px-1.5 py-0.5 hover:bg-muted"
                      >
                        {field.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bulk-file">Data file</Label>
                  <input
                    key={fileInputKey}
                    id="bulk-file"
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={(event) =>
                      setFile(event.target.files?.[0] ?? null)
                    }
                    className="block w-full cursor-pointer rounded-md border border-input bg-background text-sm file:mr-3 file:cursor-pointer file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium"
                  />
                  <p className="text-xs text-muted-foreground">
                    .csv, .xlsx or .xls, up to {MAX_ROWS} rows and 5 MB. Only
                    the first sheet of an Excel file is read.
                  </p>
                </div>

                <Button type="submit" disabled={!canValidate}>
                  {uploadMutation.isPending ? (
                    <RefreshCw className="mr-2 size-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 size-4" />
                  )}
                  {uploadMutation.isPending ? "Checking..." : "Check file"}
                </Button>
              </>
            )}

            {(uploadMutation.error || loadError) && (
              <p role="alert" className="text-sm text-destructive">
                {uploadMutation.error?.message || loadError}
              </p>
            )}

            <IssuesTable
              title="Why no row could be used"
              issues={uploadIssues}
            />
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
