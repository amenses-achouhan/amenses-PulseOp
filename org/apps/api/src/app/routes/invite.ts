import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Role } from "@prisma/client";
import { InviteService } from "../services/invite.service";

const createInviteSchema = z.object({
  email: z.string().email(),
  role: z.nativeEnum(Role),
});

export default async function inviteRoutes(app: FastifyInstance) {
  const inviteService = new InviteService();

  app.post(
    "/invites",
    {
      preHandler: [app.authenticate],
    },
    async (request, reply) => {
      const parsedBody = createInviteSchema.safeParse(request.body);

      if (!parsedBody.success) {
        return reply.code(400).send({
          message: "Validation failed",
          errors: parsedBody.error.issues,
        });
      }

      try {
        const invite = await inviteService.createInvite(
          request.user.tenantId,
          parsedBody.data.email,
          parsedBody.data.role
        );

        return reply.code(201).send(invite);
      } catch (error: unknown) {
        if (error instanceof Error) {
          switch (error.message) {
            case "Invite already exists":
              return reply.conflict(error.message);

            case "User is already a member of this tenant":
              return reply.conflict(error.message);

            default:
              break;
          }
        }

        return reply.internalServerError();
      }
    }
  );
}