import { registerAs } from '@nestjs/config';
import * as Joi from 'joi';

const envSchema = Joi.object({
  MONGODB_URI: Joi.string().uri().required(),
  STORAGE_DRIVER: Joi.string().valid('supabase', 'minio').default('minio'),
  SUPABASE_PROJECT_URL: Joi.string()
    .uri()
    .when('STORAGE_DRIVER', { is: 'supabase', then: Joi.required() }),
  SUPABASE_ANON_KEY: Joi.string()
    .min(1)
    .when('STORAGE_DRIVER', { is: 'supabase', then: Joi.required() }),
  SUPABASE_STORAGE_NAME: Joi.string()
    .min(1)
    .when('STORAGE_DRIVER', { is: 'supabase', then: Joi.required() }),
  MINIO_ENDPOINT: Joi.string()
    .uri()
    .when('STORAGE_DRIVER', { is: 'minio', then: Joi.required() }),
  MINIO_USERNAME: Joi.string()
    .min(1)
    .when('STORAGE_DRIVER', { is: 'minio', then: Joi.required() }),
  MINIO_PASSWORD: Joi.string()
    .min(1)
    .when('STORAGE_DRIVER', { is: 'minio', then: Joi.required() }),
  MINIO_BUCKET: Joi.string()
    .min(1)
    .when('STORAGE_DRIVER', { is: 'minio', then: Joi.required() }),
  // Public base URL for links to MinIO objects. Uploads use MINIO_ENDPOINT.
  MINIO_PUBLIC_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .allow('')
    .optional(),
  // Prefix that MediaUrlSeeder replaces with MINIO_PUBLIC_URL on startup.
  MINIO_OLD_PUBLIC_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .allow('')
    .optional(),
  JWT_SECRET: Joi.string().min(8).default('dev-secret-key'),
  JWT_EXPIRES_IN: Joi.string().min(2).default('7d'),
  PORT: Joi.number().port().default(3000),
  PUBLIC_SITE_URL: Joi.string().uri().default('http://localhost:3000'),
  FRONTEND_URL: Joi.string().uri().optional(),
  SMTP_HOST: Joi.string().min(1).optional(),
  SMTP_PORT: Joi.number().port().optional(),
  SMTP_SECURE: Joi.boolean().optional(),
  SMTP_USER: Joi.string().min(1).optional(),
  SMTP_PASS: Joi.string().min(1).optional(),
  SMTP_FROM_EMAIL: Joi.string().min(1).optional(),
  SMTP_FROM_NAME: Joi.string().min(1).optional(),
})
  .prefs({ abortEarly: false, convert: true })
  .unknown(true);

function validateEnv(config: NodeJS.ProcessEnv) {
  const { value, error } = envSchema.validate(config);

  if (error) {
    const details = error.details.map((d) => d.message).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return value as {
    MONGODB_URI: string;
    STORAGE_DRIVER: 'supabase' | 'minio';
    SUPABASE_PROJECT_URL: string;
    SUPABASE_ANON_KEY: string;
    SUPABASE_SERVICE_ROLE_KEY: string;
    SUPABASE_STORAGE_NAME: string;
    MINIO_ENDPOINT: string;
    MINIO_USERNAME: string;
    MINIO_PASSWORD: string;
    MINIO_BUCKET: string;
    MINIO_PUBLIC_URL?: string;
    MINIO_OLD_PUBLIC_URL?: string;
    JWT_SECRET: string;
    JWT_EXPIRES_IN: string;
    PORT: number;
    PUBLIC_SITE_URL: string;
    FRONTEND_URL?: string;
    SMTP_HOST?: string;
    SMTP_PORT?: number;
    SMTP_SECURE?: boolean;
    SMTP_USER?: string;
    SMTP_PASS?: string;
    SMTP_FROM_EMAIL?: string;
    SMTP_FROM_NAME?: string;
  };
}

export const appConfig = registerAs('app', () => {
  const env = validateEnv(process.env);

  return {
    mongodbUri: env.MONGODB_URI,
    storageDriver: env.STORAGE_DRIVER,
    supabaseProjectUrl: env.SUPABASE_PROJECT_URL,
    supabaseAnonKey: env.SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    supabaseStorageName: env.SUPABASE_STORAGE_NAME,
    minioEndpoint: env.MINIO_ENDPOINT,
    minioUsername: env.MINIO_USERNAME,
    minioPassword: env.MINIO_PASSWORD,
    minioBucket: env.MINIO_BUCKET,
    minioPublicUrl: env.MINIO_PUBLIC_URL,
    minioOldPublicUrl: env.MINIO_OLD_PUBLIC_URL,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    port: env.PORT,
    publicSiteUrl: env.PUBLIC_SITE_URL.replace(/\/$/, ''),
    frontendUrl: (env.FRONTEND_URL || env.PUBLIC_SITE_URL).replace(/\/$/, ''),
    smtpHost: env.SMTP_HOST,
    smtpPort: env.SMTP_PORT,
    smtpSecure: env.SMTP_SECURE,
    smtpUser: env.SMTP_USER,
    smtpPass: env.SMTP_PASS,
    smtpFromEmail: env.SMTP_FROM_EMAIL,
    smtpFromName: env.SMTP_FROM_NAME,
  };
});
