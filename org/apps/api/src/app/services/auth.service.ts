import bcrypt from "bcrypt";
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

      // Check if email already exists
      const existingUser = await userRepository.findByEmail(email);

      if (existingUser) {
        throw new Error("User with this email already exists");
      }

      // Hash password
      const passwordHash = await bcrypt.hash(password, 10);

      // Create tenant
      const tenant = await tenantRepository.create({
        name: tenantName,
      });

      // Create user
      const user = await userRepository.create({
        email,
        passwordHash,
        name,
      });

      // Create tenant membership with OWNER role
      await tenantUserRepository.create({
        tenantId: tenant.id,
        userId: user.id,
        role: "OWNER",
      });

      return {
        user,
        tenant,
      };
    });
  }
}