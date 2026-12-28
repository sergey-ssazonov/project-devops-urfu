export class ApiOriginConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiOriginConfigurationError";
  }
}

export function getApiOrigin(): string {
  const value = process.env.API_ORIGIN?.trim();
  if (!value) {
    throw new ApiOriginConfigurationError("API_ORIGIN is required");
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ApiOriginConfigurationError(
      "API_ORIGIN must be a valid HTTP(S) origin",
    );
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new ApiOriginConfigurationError(
      "API_ORIGIN must be an HTTP(S) origin without credentials, path, query or fragment",
    );
  }
  return url.origin;
}
