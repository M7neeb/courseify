import type { AskPicture } from '../../core/ask.ts';

const EDGE = 1500;

/** A photo, small enough to send and still sharp enough to read a worksheet. */
export async function smallPicture(file: Blob): Promise<AskPicture> {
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
    const data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
    if (!data) throw new Error('empty');
    return { type: 'image/jpeg', data };
  } finally {
    URL.revokeObjectURL(url);
  }
}
