import { z } from 'zod';

const fileId = z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/);
export const submissionSchema = z
  .object({
    prompt: z.string().min(1).max(100000),
    fileIds: z.array(fileId).min(1).max(500),
    service: z.string().trim().min(1).max(300),
    model: z.string().max(300),
    note: z.string().max(5000),
  })
  .strict();
export type CharacterSubmission = z.infer<typeof submissionSchema>;
export const outcomeSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('no_image'), reason: z.string().trim().min(1).max(5000) }).strict(),
  z
    .object({
      status: z.literal('images'),
      fileIds: z.array(fileId).min(1).max(20),
      note: z.string().max(5000),
    })
    .strict(),
]);
export type CharacterOutcome = z.infer<typeof outcomeSchema>;
export type CharacterRun = {
  id: string;
  characterId: string;
  revision: number;
  preparedAt: string;
  compilerVersion: string;
  prompt: string;
  promptSha256: string;
  maxCharacters: number | null;
  images: { number: number; fileId: string; role: string; ignore: string }[];
  submission: (CharacterSubmission & { recordedAt: string; promptSha256: string }) | null;
  outcome: (CharacterOutcome & { recordedAt: string }) | null;
};
