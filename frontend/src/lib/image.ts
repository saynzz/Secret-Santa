export async function compressImage(
  file: File,
  { maxSide = 1024, quality = 0.82, square = false, maxKb = 600 } = {},
): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Выберите файл с картинкой');
  const bitmap = await createImageBitmap(file);
  let sx = 0;
  let sy = 0;
  let sw = bitmap.width;
  let sh = bitmap.height;
  if (square) {
    const side = Math.min(sw, sh);
    sx = (sw - side) / 2;
    sy = (sh - side) / 2;
    sw = sh = side;
  }
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (let q = quality; q >= 0.4; q -= 0.12) {
    const url = canvas.toDataURL('image/jpeg', q);
    if ((url.length * 3) / 4 / 1024 <= maxKb) return url;
  }
  throw new Error('Картинка слишком большая');
}
