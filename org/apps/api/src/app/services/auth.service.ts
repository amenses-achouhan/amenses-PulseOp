import bcrypt from "bcrypt";
import { Role } from "@prisma/client";
import { prisma } from "@pulseops/data-access/prisma";
import {
  UserRepository,
  TenantRepository,
  TenantUserRepository,
} from "@pulseops/data-access";

type SignupDto = {
  email: string;
  password: string;
  tenantName: string;
  name?: string;
};

type LoginDto = {
  email: string;
  password: string;
};

export class AuthService {
  async signup({
    email,
    password,
    tenantName,
    name,
  }: SignupDto) {
    return prisma.$transaction(async (tx) => {
      const userRepository = new UserRepository(tx);
      const tenantRepository = new TenantRepository(tx);
      const tenantUserRepository = new TenantUserRepository(tx);

      const existingUser = await userRepository.findByEmail(email);

      if (existingUser) {
        throw new Error("User with this email already exists");
      }

      const passwordHash = await bcrypt.hash(password, 10);

      const tenant = await tenantRepository.create({
        name: tenantName,
      });

      const user = await userRepository.create({
        email,
        passwordHash,
        name,
      });

      await tenantUserRepository.create({
        tenantId: tenant.id,
        userId: user.id,
        role: Role.OWNER,
      });

      return {
        user,
        tenant,
        role: Role.OWNER,
      };
    });
  }

  async login({ email, password }: LoginDto) {
    const userRepository = new UserRepository(prisma);
    const tenantUserRepository = new TenantUserRepository(prisma);

    const user = await userRepository.findByEmail(email);

    if (!user) {
      throw new Error("Invalid email or password");
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!isPasswordValid) {
      throw new Error("Invalid email or password");
    }

    const membership = await tenantUserRepository.findByUserId(user.id);

    if (!membership) {
      throw new Error("User is not associated with any tenant");
    }

    return {
      user,
      tenant: membership.tenant,
      role: membership.role,
    };
  }
}