import fp from "fastify-plugin";
import jwt from "@fastify/jwt";

export default fp(async function (fastify) {
    if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET environment variable is required");
    }

    fastify.register(jwt, {
    secret: process.env.JWT_SECRET,
    });
});