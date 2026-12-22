/** Test images, 240 px on their longest side. Uploaded ones are added while the page is open. */
const svg = (content: string): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">${content}</svg>`)}`;

export interface TestImage {
  label: string;
  src: string;
  /** Multiplies the scale, so that every image shows at a similar size. */
  norm: number;
}

export const images = new Map<string, TestImage>([
  ["sphere", { label: "Esfera", norm: 1, src: svg(`<defs><radialGradient id="g" cx=".36" cy=".3" r=".75"><stop stop-color="#111"/><stop offset=".55" stop-color="#777"/><stop offset="1" stop-color="#eee"/></radialGradient></defs><rect width="240" height="240" fill="#fff"/><circle cx="120" cy="120" r="104" fill="url(#g)"/>`) }],
  ["rocket", { label: "Cohete", norm: 1, src: svg(`<path d="M120 10c40 34 48 88 40 140H80c-8-52 0-106 40-140z" fill="#5fe0e0"/><circle cx="120" cy="82" r="20" fill="#23296b"/><circle cx="120" cy="82" r="11" fill="#ffe0a3"/><path d="M80 112l-34 50v28l36-22zM160 112l34 50v28l-36-22z" fill="#d9623f"/><path d="M98 158h44l-8 34-14 36-14-36z" fill="#ff9452"/>`) }],
  ["stripes", { label: "Franjas", norm: 1, src: svg(`<rect width="240" height="240" fill="#fff"/>${Array.from({ length: 8 }, (_, i) => `<rect x="${i * 30}" width="${4 + i * 3}" height="240"/>`).join("")}`) }],
  ["gradient", { label: "Degradé", norm: 1, src: svg(`<defs><linearGradient id="g"><stop stop-color="#ff9452"/><stop offset=".5" stop-color="#5a3f8a"/><stop offset="1" stop-color="#5fe0e0"/></linearGradient></defs><rect width="240" height="240" fill="url(#g)"/>`) }],
  ["missing", { label: "Imagen que no existe", norm: 1, src: "/imagen-que-no-existe.png" }]
]);

export const findImage = (id: string): TestImage => images.get(id) ?? (images.get("sphere") as TestImage);
export const isUpload = (id: string): boolean => id.startsWith("upload:");

export async function addUpload(file: File): Promise<string> {
  const src = URL.createObjectURL(file);
  const image = new Image();
  image.src = src;
  await image.decode();
  const id = `upload:${file.name}`;
  images.set(id, { label: file.name, src, norm: 240 / Math.max(image.naturalWidth, image.naturalHeight, 1) });
  return id;
}
