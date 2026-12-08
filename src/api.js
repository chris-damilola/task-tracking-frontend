const API_URL = (
  import.meta.env.VITE_API_URL ||
  "https://task-tracking-api-production.up.railway.app/api"
).replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function request(
  path,
  { token, method = "GET", body, query } = {},
) {
  const url = new URL(`${API_URL}${path}`);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, value);
      }
    });
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(
      `Could not connect to the API at ${API_URL}. Check that the backend is running and VITE_API_URL is correct.`,
      0,
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(
      `The API returned an unreadable response (${response.status}).`,
      response.status,
    );
  }

  if (!response.ok || payload.success === false) {
    throw new ApiError(
      payload.message || `Request failed (${response.status}).`,
      response.status,
    );
  }

  return payload;
}

export const apiUrl = API_URL;
