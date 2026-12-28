import { Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import mongoose from 'mongoose';
import { appConfig } from '../../common/config/app.config';
import { MediaSchema } from '../../storage/entities/media.entity';
import { MediaUrlSeeder } from './media-url.seeder';

const OLD = 'http://10.0.0.1:9000';
const NEW = 'https://media.example.com';

type UrlFilter = { url: { $regex: RegExp } };
type UrlPipeline = [
  {
    $set: {
      url: {
        $concat: [
          { $literal: string },
          { $substrCP: [string, number, object] },
        ];
      };
    };
  },
];

describe('MediaUrlSeeder', () => {
  // Real Mongoose model with a stubbed driver call: Mongoose still validates
  // and casts the query, but nothing connects to a database.
  const model = new mongoose.Mongoose().model('Media', MediaSchema);
  const updateMany = jest.fn();
  let urls: string[];
  let log: jest.SpyInstance;
  let error: jest.SpyInstance;

  const run = (minioOldPublicUrl?: string, minioPublicUrl?: string) =>
    new MediaUrlSeeder(
      { minioOldPublicUrl, minioPublicUrl } as ConfigType<typeof appConfig>,
      model as never,
    ).onApplicationBootstrap();

  beforeEach(() => {
    urls = [];
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    // Minimal in-memory version of the one update the seeder sends.
    updateMany.mockReset();
    updateMany.mockImplementation(
      (filter: UrlFilter, [{ $set }]: UrlPipeline) => {
        const [{ $literal }, { $substrCP }] = $set.url.$concat;
        let count = 0;
        urls = urls.map((url) => {
          if (!filter.url.$regex.test(url)) return url;
          count++;
          return $literal + url.slice($substrCP[1]);
        });
        return Promise.resolve({ matchedCount: count, modifiedCount: count });
      },
    );
    model.collection.updateMany = updateMany;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('replaces the old prefix, keeps the path, and logs the counts', async () => {
    urls = [`${OLD}/tedx/uploads/a.jpg`, `${OLD}/tedx/b%20c.png?v=1`];

    await run(OLD, NEW);

    expect(error).not.toHaveBeenCalled();
    expect(urls).toEqual([
      `${NEW}/tedx/uploads/a.jpg`,
      `${NEW}/tedx/b%20c.png?v=1`,
    ]);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('matched=2 changed=2'),
    );
  });

  it('leaves URLs that do not start with the exact old prefix', async () => {
    const untouched = [
      `https://proxy.example.com/?src=${OLD}/tedx/a.jpg`,
      'http://10.0.0.1:90001/tedx/a.jpg',
      'http://10x0y0z1:9000/tedx/a.jpg',
      'https://other.example.com/a.jpg',
    ];
    urls = [...untouched];

    await run(OLD, NEW);

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(urls).toEqual(untouched);
  });

  it.each([
    ['unrelated prefixes', OLD, NEW],
    ['a new prefix that extends the old one', NEW, `${NEW}/files`],
  ])('changes nothing on the second run with %s', async (_, from, to) => {
    urls = [`${from}/tedx/a.jpg`];

    await run(from, to);
    await run(from, to);

    expect(urls).toEqual([`${to}/tedx/a.jpg`]);
    expect(log).toHaveBeenLastCalledWith(
      expect.stringContaining('matched=0 changed=0'),
    );
  });

  it('ignores trailing slashes in the configured prefixes', async () => {
    urls = [`${OLD}/tedx/a.jpg`];

    await run(`${OLD}/`, NEW);

    expect(urls).toEqual([`${NEW}/tedx/a.jpg`]);
  });

  it.each([
    ['old URL is missing', undefined, NEW],
    ['new URL is missing', OLD, undefined],
    ['both are missing', undefined, undefined],
    ['old URL is empty', '', NEW],
    ['both are equal', NEW, NEW],
    ['they differ only by a trailing slash', `${NEW}/`, NEW],
  ])('does not touch the database when %s', async (_, from, to) => {
    await run(from, to);

    expect(updateMany).not.toHaveBeenCalled();
  });

  it('logs the error and resolves when the update fails', async () => {
    updateMany.mockRejectedValue(new Error('db down'));

    await expect(run(OLD, NEW)).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('db down'),
      expect.anything(),
    );
  });
});
