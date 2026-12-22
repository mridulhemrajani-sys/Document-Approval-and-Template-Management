const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export async function apiRequest(path, options = {}) {
  // const token = localStorage.getItem("access_token")
  const headers = {
    ...(options.body instanceof FormData
      ? {}
      : options.body
        ? { "Content-Type": "application/json" }
        : {}),
    ...options.headers,
  };
  // if (token){
  //     headers.Authorization = `Bearer ${token}`
  // }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(body.detail || "Something went wrong");
    error.status = response.status;
    throw error;
  }

  if (response.status == 204) return null;

  return response.json();
}

export { BASE_URL };
