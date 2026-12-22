import { apiRequest } from "./api";

export function getTemplates() {
  return apiRequest("/templates");
}

export function getLatestTemplate(templateId) {
  return apiRequest(`/template/latest/${templateId}`);
}

export function getTemplateVersionById(versionId) {
  return apiRequest(`/template/version/${versionId}`);
}

export function getTemplateVersions(templateId) {
  return apiRequest(`/template/versions/${templateId}`);
}

export function createTemplate(formData) {
  return apiRequest("/templates", {
    method: "POST",
    body: formData,
  });
}

export function archiveTemplate(templateId) {
  return apiRequest(`/template/archive/${templateId}`, {
    method: "PATCH",
  });
}

export function createTemplateVersion(templateId, formData) {
  return apiRequest(`/template/${templateId}`, {
    method: "POST",
    body: formData,
  });
}

export function updateTemplateFields(versionId, payload){
  return apiRequest(`/template/version/${versionId}/fields`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
