import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface StoredObjectInfo {
  size: number;
  contentType?: string;
}

export interface PresignedUpload {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
}

export interface StorageAdapter {
  presignPut(key: string, contentType: string, expiresIn: number): Promise<PresignedUpload>;
  presignGet(key: string, expiresIn: number): Promise<string>;
  head(key: string): Promise<StoredObjectInfo | null>;
  get(key: string): Promise<Buffer>;
  getRange(key: string, start: number, end: number): Promise<Buffer>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface S3StorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

export class S3Storage implements StorageAdapter {
  private readonly client: S3Client;

  constructor(private readonly config: S3StorageConfig) {
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  presignPut(key: string, contentType: string, expiresIn: number): Promise<PresignedUpload> {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        ContentType: contentType,
      }),
      { expiresIn },
    ).then((url) => ({
      url,
      method: 'PUT' as const,
      headers: { 'Content-Type': contentType },
    }));
  }

  presignGet(key: string, expiresIn: number): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.config.bucket, Key: key }),
      { expiresIn },
    );
  }

  async head(key: string): Promise<StoredObjectInfo | null> {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }),
      );
      return {
        size: Number(result.ContentLength ?? 0),
        contentType: result.ContentType,
      };
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode;
      if (status === 404 || (error as Error).name === 'NotFound') return null;
      throw error;
    }
  }

  async get(key: string): Promise<Buffer> {
    const result = await this.client.send(
      new GetObjectCommand({ Bucket: this.config.bucket, Key: key }),
    );
    if (!result.Body) throw new Error('Objeto sem corpo.');
    const bytes = await result.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async getRange(key: string, start: number, end: number): Promise<Buffer> {
    const result = await this.client.send(
      new GetObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Range: `bytes=${start}-${end}`,
      }),
    );
    if (!result.Body) return Buffer.alloc(0);
    const bytes = await result.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }));
  }
}

interface MemoryObject {
  body: Buffer;
  contentType: string;
}

/** Storage em memória para testes de pipeline. Não persiste nada. */
export class MemoryStorage implements StorageAdapter {
  readonly objects = new Map<string, MemoryObject>();

  async presignPut(key: string, contentType: string): Promise<PresignedUpload> {
    return {
      url: `memory://put/${encodeURIComponent(key)}`,
      method: 'PUT',
      headers: { 'Content-Type': contentType },
    };
  }

  async presignGet(key: string): Promise<string> {
    return `memory://get/${encodeURIComponent(key)}`;
  }

  async head(key: string): Promise<StoredObjectInfo | null> {
    const object = this.objects.get(key);
    return object ? { size: object.body.length, contentType: object.contentType } : null;
  }

  async get(key: string): Promise<Buffer> {
    const object = this.objects.get(key);
    if (!object) throw new Error(`Objeto não encontrado: ${key}`);
    return Buffer.from(object.body);
  }

  async getRange(key: string, start: number, end: number): Promise<Buffer> {
    const object = this.objects.get(key);
    if (!object) throw new Error(`Objeto não encontrado: ${key}`);
    return Buffer.from(object.body.subarray(start, end + 1));
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    this.objects.set(key, { body: Buffer.from(body), contentType });
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }
}
