// import { useState } from "react";
// import { Link, useNavigate, useParams } from "react-router-dom";
// import {
//   useTemplate,
//   useLatestTemplate,
//   useCreateTemplateVersion,
// } from "@/hooks/useTemplates";
// import { Button } from "@/components/ui/button";
// import { Input } from "@/components/ui/input";
// import { Label } from "@/components/ui/label";
// import { Textarea } from "@/components/ui/textarea";
// import {
//   Card,
//   CardContent,
//   CardDescription,
//   CardHeader,
//   CardTitle,
// } from "@/components/ui/card";
// import {
//   Select,
//   SelectContent,
//   SelectItem,
//   SelectTrigger,
//   SelectValue,
// } from "@/components/ui/select";
// import { Checkbox } from "@/components/ui/checkbox";
// import {
//   ArrowLeft,
//   Plus,
//   Trash2,
//   GitBranch,
//   Loader2,
// } from "lucide-react";

// function createEmptyField() {
//   return {
//     name: "",
//     label: "",
//     type: "string",
//     required: false,
//   };
// }

// function validateFields(fields) {
//   if (fields.length === 0) {
//     return "A template version must contain at least one field.";
//   }

//   const names = new Set();

//   for (let index = 0; index < fields.length; index++) {
//     const field = fields[index];
//     const name = field.name.trim();

//     if (!name) {
//       return `Field ${index + 1}: enter a field name.`;
//     }

//     if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
//       return `Field ${index + 1}: use letters, numbers, and underscores for the field name. The name must not start with a number.`;
//     }

//     if (names.has(name.toLowerCase())) {
//       return `Field name "${name}" is duplicated.`;
//     }

//     names.add(name.toLowerCase());

//     if (!field.label.trim()) {
//       return `Field ${index + 1}: enter a display label.`;
//     }
//   }

//   return "";
// }

// function schemaToFields(currentVersion) {
//   const schema = Array.isArray(currentVersion?.fields_schema)
//     ? currentVersion.fields_schema
//     : [];

//   return schema.map((field) => ({
//     name: field.name ?? "",
//     label: field.label ?? "",
//     type: field.type ?? "string",
//     required: field.required === true,
//   }));
// }

// // Loads the template and its latest version, then hands them to the form below.
// // The form seeds its own state from them exactly once, so a later refetch can never
// // overwrite what the admin is typing.
// export default function CreateTemplateVersion() {
//   const { templateId } = useParams();
//   const navigate = useNavigate();

//   const templateQuery = useTemplate(templateId);
//   const latestQuery = useLatestTemplate(templateId, {
//     refetchOnWindowFocus: false,
//     refetchOnReconnect: false,
//   });
//   const createMutation = useCreateTemplateVersion(templateId);

//   const template = templateQuery.data ?? null;
//   const currentVersion = latestQuery.data ?? null;

//   const loadError = templateQuery.error
//     ? templateQuery.error.message || "Unable to load the latest template version."
//     : latestQuery.error
//       ? latestQuery.error.message || "Unable to load the latest template version."
//       : !templateQuery.isPending && !template
//         ? "Template not found or unavailable."
//         : "";

//   // Wait for a fresh copy of the latest version before showing the form, so it never
//   // starts from a cached copy that is out of date. Once a save is underway, stay put.
//   const waitingForFreshVersion =
//     latestQuery.isFetching &&
//     !createMutation.isPending &&
//     !createMutation.isSuccess;

//   const loading =
//     !loadError &&
//     (templateQuery.isPending || latestQuery.isPending || waitingForFreshVersion);

//   async function handleCreate(payload) {
//     await createMutation.mutateAsync(payload);

//     navigate(`/admin/templates/${templateId}/versions`, {
//       state: { successMessage: "New template version created successfully." },
//     });
//   }

//   if (loading) {
//     return (
//       <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
//         <Loader2 className="h-5 w-5 animate-spin" />
//         Loading template schema...
//       </div>
//     );
//   }

//   if (loadError || !template || !currentVersion) {
//     return (
//       <div className="mx-auto max-w-3xl space-y-4">
//         <Button variant="ghost" render={<Link to="/admin/templates"></Link>}>
//             <ArrowLeft className="mr-2 h-4 w-4" />
//             Back to Templates
//         </Button>

//         <Card>
//           <CardContent className="py-8 text-center">
//             <p className="text-sm text-destructive">
//               {loadError || "Unable to load the latest template version."}
//             </p>
//           </CardContent>
//         </Card>
//       </div>
//     );
//   }

//   return (
//     <VersionForm
//       templateId={templateId}
//       template={template}
//       currentVersion={currentVersion}
//       submitting={createMutation.isPending}
//       onCreate={handleCreate}
//     />
//   );
// }

// function VersionForm({
//   templateId,
//   template,
//   currentVersion,
//   submitting,
//   onCreate,
// }) {
//   const [fields, setFields] = useState(() => schemaToFields(currentVersion));
//   const [changeReason, setChangeReason] = useState("");
//   const [error, setError] = useState("");

//   function updateField(index, key, value) {
//     setFields((currentFields) =>
//       currentFields.map((field, fieldIndex) =>
//         fieldIndex === index
//           ? { ...field, [key]: value }
//           : field
//       )
//     );
//   }

//   function addField() {
//     setFields((currentFields) => [
//       ...currentFields,
//       createEmptyField(),
//     ]);
//   }

//   function removeField(index) {
//     setFields((currentFields) =>
//       currentFields.filter((_, fieldIndex) => fieldIndex !== index)
//     );
//   }

//   async function handleSubmit(event) {
//     event.preventDefault();
//     setError("");

//     if (!changeReason.trim()) {
//       setError("Please explain why you are creating this version.");
//       return;
//     }

//     const fieldError = validateFields(fields);

//     if (fieldError) {
//       setError(fieldError);
//       return;
//     }

//     const payload = {
//       change_reason: changeReason.trim(),
//       fields_schema: fields.map((field) => ({
//         name: field.name.trim(),
//         label: field.label.trim(),
//         type: field.type,
//         required: field.required,
//       })),
//     };

//     try {
//       await onCreate(payload);
//     } catch (err) {
//       setError(err.message || "Unable to create a new template version.");
//     }
//   }

//   return (
//     <div className="mx-auto max-w-4xl space-y-6">
//       <div>
//         <Button
//           variant="ghost"
//           size="sm"
//           render={<Link to={`/admin/templates/${templateId}/versions`}/>}
//           className="mb-3 -ml-3"
//         >
          
//             <ArrowLeft className="mr-2 h-4 w-4" />
//             Back to Version History
//         </Button>

//         <div className="flex items-center gap-2">
//           <GitBranch className="h-6 w-6 text-muted-foreground" />
//           <h1 className="text-2xl font-bold tracking-tight">
//             Create Template Version
//           </h1>
//         </div>

//         <p className="mt-2 text-sm text-muted-foreground">
//           {template?.name} · Current version: v{currentVersion?.version}
//         </p>
//       </div>

//       <Card>
//         <CardHeader>
//           <CardTitle>Version Information</CardTitle>
//           <CardDescription>
//             A new version preserves the previous schema for existing documents.
//           </CardDescription>
//         </CardHeader>

//         <CardContent className="space-y-2">
//           <Label htmlFor="change-reason">Change Reason</Label>
//           <Textarea
//             id="change-reason"
//             placeholder="Explain what changed and why..."
//             value={changeReason}
//             onChange={(event) => setChangeReason(event.target.value)}
//             rows={3}
//             required
//           />
//         </CardContent>
//       </Card>

//       <form onSubmit={handleSubmit} className="space-y-6">
//         <Card>
//           <CardHeader>
//             <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
//               <div>
//                 <CardTitle>Field Schema</CardTitle>
//                 <CardDescription className="mt-1">
//                   The current version's fields are pre-filled. Edit them
//                   or add and remove fields as needed.
//                 </CardDescription>
//               </div>

//               <Button type="button" variant="outline" onClick={addField}>
//                 <Plus className="mr-2 h-4 w-4" />
//                 Add Field
//               </Button>
//             </div>
//           </CardHeader>

//           <CardContent className="space-y-4">
//             {fields.length === 0 && (
//               <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
//                 No fields in this schema. Add a field to continue.
//               </p>
//             )}

//             {fields.map((field, index) => (
//               <div
//                 key={index}
//                 className="space-y-4 rounded-lg border bg-muted/20 p-4"
//               >
//                 <div className="flex items-center justify-between">
//                   <h3 className="font-medium">Field {index + 1}</h3>

//                   <Button
//                     type="button"
//                     variant="ghost"
//                     size="icon"
//                     onClick={() => removeField(index)}
//                     aria-label={`Remove field ${index + 1}`}
//                   >
//                     <Trash2 className="h-4 w-4 text-destructive" />
//                   </Button>
//                 </div>

//                 <div className="grid gap-4 sm:grid-cols-2">
//                   <div className="space-y-2">
//                     <Label htmlFor={`field-name-${index}`}>
//                       Field Name
//                     </Label>
//                     <Input
//                       id={`field-name-${index}`}
//                       value={field.name}
//                       onChange={(event) =>
//                         updateField(index, "name", event.target.value)
//                       }
//                       placeholder="e.g. project_title"
//                       required
//                     />
//                   </div>

//                   <div className="space-y-2">
//                     <Label htmlFor={`field-label-${index}`}>
//                       Display Label
//                     </Label>
//                     <Input
//                       id={`field-label-${index}`}
//                       value={field.label}
//                       onChange={(event) =>
//                         updateField(index, "label", event.target.value)
//                       }
//                       placeholder="e.g. Project Title"
//                       required
//                     />
//                   </div>

//                   <div className="space-y-2">
//                     <Label>Field Type</Label>
//                     <Select
//                       value={field.type}
//                       onValueChange={(value) =>
//                         updateField(index, "type", value)
//                       }
//                     >
//                       <SelectTrigger>
//                         <SelectValue placeholder="Select field type" />
//                       </SelectTrigger>
//                       <SelectContent>
//                         <SelectItem value="string">Text</SelectItem>
//                         <SelectItem value="integer">Integer</SelectItem>
//                         <SelectItem value="float">Decimal</SelectItem>
//                         <SelectItem value="boolean">Yes / No</SelectItem>
//                       </SelectContent>
//                     </Select>
//                   </div>

//                   <div className="flex items-center gap-3 sm:pt-7">
//                     <Checkbox
//                       id={`field-required-${index}`}
//                       checked={field.required}
//                       onCheckedChange={(checked) =>
//                         updateField(index, "required", checked === true)
//                       }
//                     />
//                     <Label
//                       htmlFor={`field-required-${index}`}
//                       className="cursor-pointer"
//                     >
//                       Required field
//                     </Label>
//                   </div>
//                 </div>
//               </div>
//             ))}
//           </CardContent>
//         </Card>

//         {error && (
//           <div
//             role="alert"
//             className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
//           >
//             {error}
//           </div>
//         )}

//         <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
//           <Button variant="outline" type="button" render={<Link to={`/admin/templates/${templateId}/versions`}/>}>
            
//               Cancel
//           </Button>

//           <Button type="submit" disabled={submitting}>
//             {submitting ? (
//               <Loader2 className="mr-2 h-4 w-4 animate-spin" />
//             ) : (
//               <Plus className="mr-2 h-4 w-4" />
//             )}
//             {submitting ? "Creating Version..." : "Create Version"}
//           </Button>
//         </div>
//       </form>
//     </div>
//   );
// }

import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  useTemplate,
  useLatestTemplate,
  useCreateTemplateVersion,
} from "@/hooks/useTemplates";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  ArrowLeft,
  FileText,
  Upload,
  GitBranch,
  Loader2,
  X,
} from "lucide-react";

export default function CreateTemplateVersion() {
  const { templateId } = useParams();
  const navigate = useNavigate();

  const templateQuery = useTemplate(templateId);
  const latestQuery = useLatestTemplate(templateId, {
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const createMutation = useCreateTemplateVersion(templateId);

  const template = templateQuery.data ?? null;
  const currentVersion = latestQuery.data ?? null;

  const [changeReason, setChangeReason] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");

  const loading =
    templateQuery.isPending || latestQuery.isPending;

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0];

    setError("");

    if (!selectedFile) {
      setFile(null);
      return;
    }

    if (!selectedFile.name.toLowerCase().endsWith(".docx")) {
      setError("Please upload a valid .docx file.");
      event.target.value = "";
      setFile(null);
      return;
    }

    if (selectedFile.size > 10 * 1024 * 1024) {
      setError("File size must not exceed 10 MB.");
      event.target.value = "";
      setFile(null);
      return;
    }

    setFile(selectedFile);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!changeReason.trim()) {
      setError("Please explain why you are creating this version.");
      return;
    }

    if (!file) {
      setError("Please upload a DOCX template file.");
      return;
    }

    const formData = new FormData();

    formData.append("file", file);
    formData.append("change_reason", changeReason.trim());

    try {
      await createMutation.mutateAsync(formData);

      navigate(`/admin/templates/${templateId}/versions`, {
        state: {
          successMessage: "New template version created successfully.",
        },
      });
    } catch (err) {
      setError(
        err.message || "Unable to create a new template version."
      );
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading template...
      </div>
    );
  }

  if (templateQuery.error || latestQuery.error || !template || !currentVersion) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Button
          variant="ghost"
          render={<Link to="/admin/templates" />}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Templates
        </Button>

        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm text-destructive">
              {templateQuery.error?.message ||
                latestQuery.error?.message ||
                "Unable to load template information."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          render={
            <Link to={`/admin/templates/${templateId}/versions`} />
          }
          className="mb-3 -ml-3"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Version History
        </Button>

        <div className="flex items-center gap-2">
          <GitBranch className="h-6 w-6 text-muted-foreground" />
          <h1 className="text-2xl font-bold tracking-tight">
            Create Template Version
          </h1>
        </div>

        <p className="mt-2 text-sm text-muted-foreground">
          {template.name} · Current version: v{currentVersion.version}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Version Information</CardTitle>
            <CardDescription>
              Upload a revised DOCX file to create a new version.
              The previous version will remain available.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-2">
            <Label htmlFor="change-reason">
              Change Reason
            </Label>

            <Textarea
              id="change-reason"
              placeholder="Explain what changed and why..."
              value={changeReason}
              onChange={(event) =>
                setChangeReason(event.target.value)
              }
              rows={3}
              required
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upload New DOCX Template</CardTitle>
            <CardDescription>
              Upload the redesigned Word document containing
              placeholders such as {"{{employee_name}}"} and
              {"{{department}}"}.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="template-file">
                DOCX File
              </Label>

              <div className="rounded-lg border-2 border-dashed p-6">
                <div className="flex flex-col items-center gap-3 text-center">
                  <Upload className="h-8 w-8 text-muted-foreground" />

                  <div>
                    <p className="text-sm font-medium">
                      Select your updated template
                    </p>
                    <p className="text-xs text-muted-foreground">
                      DOCX only · Maximum 10 MB
                    </p>
                  </div>

                  <Input
                    id="template-file"
                    type="file"
                    accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={handleFileChange}
                    className="max-w-sm"
                  />
                </div>
              </div>
            </div>

            {file && (
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="h-5 w-5 shrink-0 text-primary" />

                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {file.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setFile(null)}
                  aria-label="Remove selected file"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            type="button"
            render={
              <Link to={`/admin/templates/${templateId}/versions`} />
            }
          >
            Cancel
          </Button>

          <Button
            type="submit"
            disabled={createMutation.isPending}
          >
            {createMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <GitBranch className="mr-2 h-4 w-4" />
            )}

            {createMutation.isPending
              ? "Creating Version..."
              : "Create Version"}
          </Button>
        </div>
      </form>
    </div>
  );
}