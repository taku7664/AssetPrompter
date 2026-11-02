import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { imageSize } from 'image-size';
import sharp from 'sharp';
import { Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReferenceImage } from '../src/core/model.ts';

/** 원본 바이트를 관리 폴더에 보관합니다. 파일 경로는 해시로만 만들며 원본을 수정하지 않습니다. */
export class ImageStore {
  readonly directory: string;
  constructor(directory: string) {
    this.directory = resolve(directory);
    mkdirSync(this.directory, { recursive: true });
  }
  async save(bytes: Buffer, name: string): Promise<ReferenceImage> {
    if (!bytes.length || bytes.length > 20 * 1024 * 1024)
      throw new Error('이미지는 20MB 이하로 등록하세요.');
    let dimensions: ReturnType<typeof imageSize>;
    try {
      dimensions = imageSize(bytes);
    } catch {
      throw new Error('이미지 파일을 읽지 못했습니다. PNG·JPEG·WebP 파일을 선택하세요.');
    }
    const type = dimensions.type === 'jpeg' ? 'jpg' : dimensions.type;
    if (!['png', 'jpg', 'webp'].includes(type ?? '') || !dimensions.width || !dimensions.height)
      throw new Error('PNG·JPEG·WebP 이미지만 등록할 수 있습니다.');
    try {
      // 크기 헤더만 있는 파일도 통과하므로 모든 프레임을 해독한 뒤 원본을 저장합니다.
      await pipeline(
        sharp(bytes, { failOn: 'warning', animated: true }).raw(),
        new Writable({
          write(_chunk, _encoding, done) {
            done();
          },
        }),
      );
    } catch {
      throw new Error(
        '이미지가 손상됐거나 해독할 수 없습니다. 온전한 PNG·JPEG·WebP 파일을 선택하세요.',
      );
    }
    const mime = type === 'jpg' ? 'image/jpeg' : (`image/${type}` as ReferenceImage['mime']);
    const fileId = `${createHash('sha256').update(bytes).digest('hex')}.${type}`;
    const path = join(this.directory, fileId);
    if (!existsSync(path)) writeFileSync(path, bytes, { flag: 'wx' });
    return {
      id: crypto.randomUUID(),
      name: name.trim().slice(0, 300) || '참조 이미지',
      fileId,
      mime,
      width: dimensions.width,
      height: dimensions.height,
      kind: 'source',
      sourceNote: '',
    };
  }
  path(fileId: string) {
    if (!/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(fileId)) return null;
    const path = join(this.directory, fileId);
    return existsSync(path) ? path : null;
  }
  dimensions(fileId: string) {
    const path = this.path(fileId);
    if (!path) return null;
    const size = imageSize(readFileSync(path));
    const swapped =
      size.orientation !== undefined && size.orientation >= 5 && size.orientation <= 8;
    return {
      width: swapped ? size.height : size.width,
      height: swapped ? size.width : size.height,
    };
  }
}
