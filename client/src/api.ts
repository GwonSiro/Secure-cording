
 // [R13-5] 상태 변경 요청에 사용할 CSRF 토큰을 가져온다.
async function getCsrfToken(): Promise<string> {
  const res = await fetch("/api/auth/csrf", {
    method: "GET",
    credentials: "same-origin"
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error("CSRF 토큰 요청 실패");
  }

  return data.csrfToken;
}

// [R13-5] POST, PUT, DELETE 요청에 CSRF 토큰을 추가한다.
export async function api<T = unknown>(path: string, method = "GET", body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};

  if (body) {
    headers["Content-Type"] = "application/json";
  }

  if (["POST", "PUT", "DELETE"].includes(method.toUpperCase())) {
    headers["X-CSRF-Token"] = await getCsrfToken();
  }

  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.message ?? `요청 실패 (${res.status})`);
  }

  return data as T;
}

// [R13-5] 파일 업로드 요청에도 CSRF 토큰을 전달한다.
export async function uploadFile(postId: number, file: File): Promise<void> {
  const form = new FormData();
  form.append("postId", String(postId));
  form.append("file", file);

  const csrfToken = await getCsrfToken();

  const res = await fetch("/api/files/upload", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "X-CSRF-Token": csrfToken
    },
    body: form
  });

  if (!res.ok) {
    throw new Error("파일 업로드 실패");
  }
}

export function downloadUrl(storedName: string): string {
  return `/api/files/download?name=${encodeURIComponent(storedName)}`;
}
