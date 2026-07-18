import { prisma } from '../../prisma/index.js';

/**
 * UserRepository scaffold.
 * Methods are stubbed — implement business logic in a future task.
 */
export class UserRepository {
  async findById(_id: string): Promise<never> {
    void prisma; // dependency declared — inject logic here
    throw new Error('Not Implemented: UserRepository.findById');
  }

  async findByEmail(_email: string): Promise<never> {
    throw new Error('Not Implemented: UserRepository.findByEmail');
  }

  async create(_data: { email: string; name?: string }): Promise<never> {
    throw new Error('Not Implemented: UserRepository.create');
  }
}
