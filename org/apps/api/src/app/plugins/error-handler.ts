import fp from 'fastify-plugin';
import { FastifyPluginAsync } from 'fastify';
import {
  TokenExpiredException,
  InvalidCredentialsException,
  SessionReuseDetected,
} from '@pulseops/auth';

const errorHandlerPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.setErrorHandler((error, request, reply) => {
    // Auth domain errors → 401
    if (error instanceof TokenExpiredException) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: error.message,
        code: error.code,
      });
    }

    if (error instanceof InvalidCredentialsException) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: error.message,
        code: error.code,
      });
    }

    if (error instanceof SessionReuseDetected) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: error.message,
        code: error.code,
        clearSessions: true,
      });
    }

    // Prisma unique constraint violation → 409
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return reply.status(409).send({
        statusCode: 409,
        error: 'Conflict',
        message: 'A record with this value already exists',
        code: 'DUPLICATE_ENTRY',
      });
    }

    // Fastify validation errors → 422
    if (error && typeof error === 'object' && 'validation' in error) {
      return reply.status(422).send({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: error.message,
        code: 'VALIDATION_ERROR',
      });
    }

    // Default 500 for unhandled errors (don't leak internals)
    fastify.log.error(error, 'Unhandled error');
    return reply.status(500).send({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'An unexpected error occurred',
      code: 'INTERNAL_ERROR',
    });
  });
};

export default fp(errorHandlerPlugin);