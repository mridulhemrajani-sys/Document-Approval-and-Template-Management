import { BASE_URL } from "./api";

// FastAPI can return `detail` as a string, a list (validation errors) or an
// object (the bulk endpoints), so turn any of them into a readable message.
function formatDetail(detail) {
  if (!detail) return "Something went wrong";
  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return detail.map((item) => item?.msg || JSON.stringify(item)).join("; ");
  }

  let message = detail.message || "Something went wrong";
  const extras = [
    ...(detail.missing_columns ?? []),
    ...(detail.unknown_fields ?? []),
  ];

  if (extras.length) message += `: ${extras.join(", ")}`;

  return message;
}

async function request(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    credentials: "include",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(formatDetail(body.detail));
    error.status = response.status;
    // Keeps structured data such as `validation_errors` for the page to show
    error.detail = body.detail;
    throw error;
  }

  return response;
}

export async function uploadBulkFile(templateVersionId, file, titlePattern) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("title_pattern", titlePattern);

  const response = await request(`/bulk/${templateVersionId}/upload`, {
    method: "POST",
    body: formData,
  });

  return response.json();
}

export async function listBulkBatches() {
  const response = await request("/bulk");
  return response.json();
}

// Removes an uploaded batch that was never started
export async function discardBulkBatch(batchId) {
  await request(`/bulk/${batchId}`, { method: "DELETE" });
  return null;
}

export async function startBulkBatch(batchId) {
  const response = await request(`/bulk/${batchId}/start`, { method: "POST" });
  return response.json();
}

export async function getBulkBatch(batchId) {
  const response = await request(`/bulk/${batchId}`);
  return response.json();
}

export async function cancelBulkBatch(batchId) {
  const response = await request(`/bulk/${batchId}/cancel`, { method: "POST" });
  return response.json();
}

export async function submitBulkBatch(batchId) {
  const response = await request(`/bulk/${batchId}/submit`, { method: "POST" });
  return response.json();
}

export async function downloadBulkZip(batchId) {
  const response = await request(`/bulk/${batchId}/download`);
  return response.blob();
}

export function bulkEventsUrl(batchId) {
  return `${BASE_URL}/bulk/${batchId}/events`;
}
