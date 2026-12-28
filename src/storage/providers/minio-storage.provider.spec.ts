import type { ConfigType } from '@nestjs/config';
import { Client } from 'minio';
import { appConfig } from '../../common/config/app.config';
import { MinioStorageProvider } from './minio-storage.provider';

const mockPutObject = jest.fn();

jest.mock('minio', () => ({
  Client: jest.fn(() => ({ putObject: mockPutObject })),
}));

function create_provider(minioPublicUrl?: string): MinioStorageProvider {
  return new MinioStorageProvider({
    minioEndpoint: 'http://10.0.0.1:9000',
    minioUsername: 'user',
    minioPassword: 'password',
    minioBucket: 'tedx',
    minioPublicUrl,
  } as ConfigType<typeof appConfig>);
}

describe('MinioStorageProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('builds public URLs from MINIO_PUBLIC_URL when set', () => {
    expect(
      create_provider('https://media.example.com').get_public_url(
        'uploads/a.jpg',
      ),
    ).toBe('https://media.example.com/tedx/uploads/a.jpg');
  });

  it('does not duplicate slashes when MINIO_PUBLIC_URL ends with one', () => {
    expect(
      create_provider('https://media.example.com/').get_public_url(
        '/uploads/a.jpg',
      ),
    ).toBe('https://media.example.com/tedx/uploads/a.jpg');
  });

  it.each([undefined, ''])(
    'falls back to MINIO_ENDPOINT when MINIO_PUBLIC_URL is %p',
    (public_url) => {
      expect(create_provider(public_url).get_public_url('uploads/a.jpg')).toBe(
        'http://10.0.0.1:9000/tedx/uploads/a.jpg',
      );
    },
  );

  it('uploads through MINIO_ENDPOINT even when MINIO_PUBLIC_URL is set', async () => {
    const body = Buffer.from('x');
    await create_provider('https://media.example.com').upload_object({
      key: 'uploads/a.jpg',
      body,
      content_type: 'image/jpeg',
    });

    expect(Client).toHaveBeenCalledTimes(1);
    expect(Client).toHaveBeenCalledWith(
      expect.objectContaining({
        endPoint: '10.0.0.1',
        port: 9000,
        useSSL: false,
      }),
    );
    expect(mockPutObject).toHaveBeenCalledWith(
      'tedx',
      'uploads/a.jpg',
      body,
      1,
      { 'Content-Type': 'image/jpeg' },
    );
  });
});
