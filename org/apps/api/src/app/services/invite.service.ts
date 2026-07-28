import { Role } from "@prisma/client";
import { prisma } from "@pulseops/data-access/prisma";
import {
  InviteRepository,
  TenantUserRepository,
  UserRepository,
} from "@pulseops/data-access";

export class InviteService {
  async createInvite(
    tenantId: string,
    email: string,
    role: Role
  ) {
    const inviteRepository = new InviteRepository(prisma);
    const userRepository = new UserRepository(prisma);
    const tenantUserRepository = new TenantUserRepository(prisma);

    // Check if an invite already exists
    const existingInvite =
      await inviteRepository.findByTenantAndEmail(
        tenantId,
        email
      );

    if (existingInvite) {
      throw new Error("Invite already exists");
    }

    // Check if the user already exists
    const user = await userRepository.findByEmail(email);

    // If the user exists, check if they're already a member
    if (user) {
      const membership =
        await tenantUserRepository.findByUserId(user.id);

      if (membership && membership.tenantId === tenantId) {
        throw new Error(
          "User is already a member of this tenant"
        );
      }
    }

    // Create invite
    return inviteRepository.create({
      email,
      tenantId,
      role,
    });
  }
}