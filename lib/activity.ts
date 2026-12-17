import { prisma } from "@/lib/prisma";

export async function recordActivity(
  actorUserId: string,
  action: string,
  summary: string,
) {
  await prisma.activityEvent.create({
    data: { actorUserId, action, summary },
  });
}
