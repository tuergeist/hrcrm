"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Channel, FollowUpNumber } from "@/generated/prisma/enums";
import { recordFollowUp } from "@/server/db/follow-up";

const recordFollowUpDoneSchema = z.object({
  followUpNumber: z.enum(FollowUpNumber),
  sentAt: z.coerce.date(),
  channel: z.enum(Channel),
});

/** FR-010: records that a due follow-up was sent. No stage change. */
export async function recordFollowUpDone(
  sequenceId: string,
  formData: FormData,
): Promise<void> {
  const parsed = recordFollowUpDoneSchema.parse({
    followUpNumber: formData.get("followUpNumber"),
    sentAt: formData.get("sentAt"),
    channel: formData.get("channel"),
  });

  await recordFollowUp(
    sequenceId,
    parsed.followUpNumber,
    parsed.sentAt,
    parsed.channel,
  );

  revalidatePath("/follow-ups");
  revalidatePath("/today");
}
