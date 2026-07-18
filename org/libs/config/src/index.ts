import { z } from "zod";

export const env = z
  .object({
    PORT: z.string(),
    DATABASE_URL: z.string(),
    REDIS_URL: z.string(),
    NODE_ENV: z.string(),
  })
  .parse(process.env);