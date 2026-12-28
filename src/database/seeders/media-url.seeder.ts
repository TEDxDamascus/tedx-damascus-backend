import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { appConfig } from '../../common/config/app.config';
import { Media, MediaDocument } from '../../storage/entities/media.entity';

function strip_trailing_slashes(url: string | undefined): string {
  return (url ?? '').replace(/\/+$/, '');
}

function escape_regex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replaces the MINIO_OLD_PUBLIC_URL prefix with MINIO_PUBLIC_URL in Media.url.
 * Runs on every startup; already migrated records no longer match.
 */
@Injectable()
export class MediaUrlSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(MediaUrlSeeder.name);

  constructor(
    @Inject(appConfig.KEY)
    private readonly config: ConfigType<typeof appConfig>,
    @InjectModel(Media.name)
    private readonly mediaModel: Model<MediaDocument>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const old_prefix = strip_trailing_slashes(this.config.minioOldPublicUrl);
    const new_prefix = strip_trailing_slashes(this.config.minioPublicUrl);

    if (!old_prefix || !new_prefix || old_prefix === new_prefix) {
      return;
    }

    try {
      // (?:/|$) stops ":9000" from matching ":90001". The negative lookahead
      // skips migrated URLs when the new prefix itself extends the old one.
      const url_pattern = new RegExp(
        `^(?!${escape_regex(new_prefix)}(?:/|$))${escape_regex(old_prefix)}(?:/|$)`,
      );

      const result = await this.mediaModel
        .updateMany(
          { url: { $regex: url_pattern } },
          [
            {
              $set: {
                url: {
                  $concat: [
                    { $literal: new_prefix },
                    {
                      $substrCP: [
                        '$url',
                        old_prefix.length,
                        { $strLenCP: '$url' },
                      ],
                    },
                  ],
                },
              },
            },
          ],
          // Mongoose rejects aggregation pipeline updates without this option.
          { updatePipeline: true },
        )
        .exec();

      this.logger.log(
        `Media URL migration: matched=${result.matchedCount} changed=${result.modifiedCount}`,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Media URL migration failed: ${message}`,
        err instanceof Error ? err.stack : undefined,
      );
    }
  }
}
