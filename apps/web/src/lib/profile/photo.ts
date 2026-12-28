/**
 * A photo as a small square, for a round profile picture. It is made in the browser and stays there: nothing is sent.
 * Fails when the file isn't a picture this browser can show.
 */
export async function squarePhoto(file: Blob, side = 256): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const photo = new Image();
    photo.src = url;
    await photo.decode();
    const { naturalWidth: w, naturalHeight: h } = photo;
    const part = Math.min(w, h);
    if (!part) throw new Error('This picture has no size');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const c = canvas.getContext('2d');
    if (!c) throw new Error('This browser cannot draw');
    // A see-through picture gets a white ground.
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, side, side);
    c.imageSmoothingQuality = 'high';
    // On a photo that is higher than wide, a face is mostly above the middle.
    c.drawImage(photo, (w - part) / 2, (h - part) * (h > w ? 0.3 : 0.5), part, part, 0, 0, side, side);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}
