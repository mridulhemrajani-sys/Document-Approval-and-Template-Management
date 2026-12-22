import { apiRequest, BASE_URL } from "./api";

export function getReviewQueue() {
  return apiRequest("/review");
}

export function getReviewDocument(documentId) {
  return apiRequest(`/review/${documentId}`);
}

export function requestDocumentChanges(documentId, comment) {
  return apiRequest(`/review/change/${documentId}`, {
    method: "PATCH",
    bocy : JSON.stringify({ comment }),
  });
}

export function approveDocument(documentId, comment) {
  return apiRequest(`/review/approve/${documentId}`, {
    method: "PATCH",
    bocy: JSON.stringify({ comment }),
  });
}

export function rejectDocument(documentId, comment) {
  return apiRequest(`/review/reject/${documentId}`, {
    method: "PATCH",
    body: JSON.stringify({ comment }),
  });
}

export async function downloadReviewDocument(documentId){
  const response = await fetch(`${BASE_URL}/review/${documentId}/download`, {
    method: "GET",
    credentials: "include",
  })
  if (!response.ok) {
    let message = "Failed to download document";
    try{
      const error = await response.json();
      if (typeof error.detail === "string"){
        message = error.detail
      }
    } catch{}
    throw new Error(message)
  } 
  return response.blob();
}