export async function compress(file: File) {
  const img = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1200 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * ratio));
    canvas.height = Math.max(1, Math.round(img.height * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Không thể xử lý ảnh.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((v) => (v ? resolve(v) : reject(Error())), 'image/webp', 0.8),
    );
    if (blob.size > 5242880 || blob.type !== 'image/webp') throw Error('Không thể nén ảnh.');
    return blob;
  } finally {
    img.close();
  }
}
