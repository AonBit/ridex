export type ImageType = { mimeType: "image/jpeg" | "image/png"; extension: "jpg" | "png" };

const SIGNATURES: { type: ImageType; bytes: number[] }[] = [
  { type: { mimeType: "image/jpeg", extension: "jpg" }, bytes: [0xff, 0xd8, 0xff] },
  {
    type: { mimeType: "image/png", extension: "png" },
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  }
];

/** Detects JPEG/PNG from the leading magic bytes; the client-declared MIME type is not trusted. */
export function detectImageType(data: Uint8Array): ImageType | null {
  const match = SIGNATURES.find(
    ({ bytes }) => data.length >= bytes.length && bytes.every((byte, index) => data[index] === byte)
  );
  return match?.type ?? null;
}
