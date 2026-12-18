// Prefix a public/ path with the GitHub Pages basePath.
export const asset = (path: string) => `${process.env.NEXT_PUBLIC_BASE_PATH || ""}${path}`;
