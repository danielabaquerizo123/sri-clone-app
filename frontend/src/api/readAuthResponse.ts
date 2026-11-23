export async function readAuthResponse(response: Response) {
  const contentType = response.headers.get("content-type") || "";
  const invalidResponse = () => new Error(
    `El servicio de autenticación devolvió una respuesta inesperada (HTTP ${response.status}). Intente nuevamente más tarde.`
  );

  if (!/^application\/(?:json|[\w.-]+\+json)(?:\s*;|$)/i.test(contentType)) {
    throw invalidResponse();
  }

  try {
    const data = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw invalidResponse();
    }
    return data;
  } catch {
    throw invalidResponse();
  }
}
