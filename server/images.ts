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
  /** 표시 방향 기준 픽셀 영역을 PNG로 보관합니다. 원본 파일은 수정하지 않습니다. */
  async crop(fileId: string, area: { left: number; top: number; width: number; height: number }) {
    const path = this.path(fileId);
    const dimensions = this.dimensions(fileId);
    if (!path || !dimensions) throw new Error('자를 원본 이미지를 찾지 못했습니다.');
    if (
      Object.values(area).some((value) => !Number.isInteger(value)) ||
      area.left < 0 ||
      area.top < 0 ||
      area.width < 1 ||
      area.height < 1 ||
      area.left + area.width > dimensions.width ||
      area.top + area.height > dimensions.height
    )
      throw new Error('자르기 영역이 원본 이미지 범위를 벗어났습니다.');
    const bytes = await sharp(path).autoOrient().extract(area).png().toBuffer();
    return this.save(bytes, '원본 영역');
  }
  /** 네 귀퉁이 색을 배경으로 보고, 배경과 다른 픽셀이 있는 가로 구간을 찾습니다. */
  async figureSpans(fileId: string) {
    const path = this.path(fileId);
    if (!path) throw new Error('나눌 이미지를 찾지 못했습니다.');
    const { data, info } = await sharp(path)
      .autoOrient()
      .flatten({ background: '#ffffff' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height, channels } = info;
    const corners = [0, width - 1, (height - 1) * width, height * width - 1].map(
      (pixel) => pixel * channels,
    );
    const middle = (offset: number) =>
      corners.map((i) => data[i + offset]).sort((a, b) => a - b)[1];
    const background = { r: middle(0), g: middle(1), b: middle(2) };
    const limit = Math.max(2, Math.round(height * 0.003));
    const spans: [number, number][] = [];
    let start = -1;
    for (let x = 0; x <= width; x++) {
      let count = 0;
      if (x < width)
        for (let y = 0; y < height && count <= limit; y++) {
          const i = (y * width + x) * channels;
          if (
            Math.abs(data[i] - background.r) > 24 ||
            Math.abs(data[i + 1] - background.g) > 24 ||
            Math.abs(data[i + 2] - background.b) > 24
          )
            count++;
        }
      if (count > limit && start < 0) start = x;
      if (count <= limit && start >= 0) {
        spans.push([start, x - 1]);
        start = -1;
      }
    }
    return { width, height, spans, background };
  }
  /** 영역을 그대로 자른 뒤 배경색 여백만 붙여 지정한 크기로 맞춥니다. 인물 픽셀은 바꾸지 않습니다. */
  async cropToCanvas(
    fileId: string,
    area: { left: number; top: number; width: number; height: number },
    canvas: { width: number; height: number },
    background: { r: number; g: number; b: number },
  ) {
    const path = this.path(fileId);
    const dimensions = this.dimensions(fileId);
    if (!path || !dimensions) throw new Error('자를 원본 이미지를 찾지 못했습니다.');
    if (
      area.left < 0 ||
      area.top < 0 ||
      area.left + area.width > dimensions.width ||
      area.top + area.height > dimensions.height ||
      canvas.width < area.width ||
      canvas.height < area.height
    )
      throw new Error('자르기 영역이 원본 이미지 범위를 벗어났습니다.');
    const left = Math.floor((canvas.width - area.width) / 2);
    const top = Math.floor((canvas.height - area.height) / 2);
    const bytes = await sharp(path)
      .autoOrient()
      .flatten({ background })
      .extract(area)
      .extend({
        left,
        right: canvas.width - area.width - left,
        top,
        bottom: canvas.height - area.height - top,
        background: { ...background, alpha: 1 },
      })
      .png()
      .toBuffer();
    return this.save(bytes, '시점 조각');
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
