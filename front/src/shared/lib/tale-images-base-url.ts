import "server-only";

export function getTaleImagesBaseUrl(): string | undefined {
  const bucket = process.env.TALE_IMAGES_BUCKET?.trim();
  if (!bucket) return undefined;

  const prefix = process.env.TALE_IMAGES_PREFIX?.trim() ?? "tales";
  const path = [bucket, ...prefix.split("/").filter(Boolean)]
    .map(encodeURIComponent)
    .join("/");
  return `https://storage.yandexcloud.net/${path}`;
}
