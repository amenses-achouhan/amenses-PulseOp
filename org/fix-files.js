const fs = require('fs');

// Fix JWT service - change import path
let c = fs.readFileSync('libs/auth/src/jwt/jwt.service.ts', 'utf8');
c = c.replace("from './errors/auth-errors'", "from '../errors/auth-errors'");
fs.writeFileSync('libs/auth/src/jwt/jwt.service.ts', c);
console.log('jwt: fixed import path');

// Fix session service - change import path + fix syntax errors
let s = fs.readFileSync('libs/auth/src/session/session.service.ts', 'utf8');
s = s.replace("from './errors/auth-errors'", "from '../errors/auth-errors'");

// Fix the nullish coalescing syntax that got mangled by formatter
s = s.replace(/ipAddress\? Null/g, 'ipAddress ?? null');
s = s.replace(/userAgent\? Null/g, 'userAgent ?? null');

fs.writeFileSync('libs/auth/src/session/session.service.ts', s);
console.log('session: fixed import path and syntax errors');

// Verify
console.log('JWT line 1:', JSON.stringify(fs.readFileSync('libs/auth/src/jwt/jwt.service.ts', 'utf8').split('\n')[0]));
console.log('Session line 37:', JSON.stringify(fs.readFileSync('libs/auth/src/session/session.service.ts', 'utf8').split('\n')[36]));