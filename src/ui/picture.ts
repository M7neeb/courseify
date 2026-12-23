import type { AskPicture } from '../core/ask.ts';

const EDGE = 1500;

/** A photo drawn small enough to send or keep, and still sharp enough to read a worksheet. */
async function drawn(file: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = 'white';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function smallPicture(file: Blob): Promise<AskPicture> {
  const data = (await drawn(file)).toDataURL('image/jpeg', 0.85).split(',')[1];
  if (!data) throw new Error('empty');
  return { type: 'image/jpeg', data };
}

/** The same as a file, to keep with a note. */
export async function smallPhoto(file: Blob): Promise<ArrayBuffer> {
  const canvas = await drawn(file);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
  if (!blob) throw new Error('empty');
  return blob.arrayBuffer();
}
