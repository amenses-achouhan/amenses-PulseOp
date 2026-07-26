import { readFileSync, writeFileSync } from 'fs';

const files = [
  'libs/auth/src/jwt/jwt.service.ts',
  'libs/auth/src/session/session.service.ts',
  'libs/auth/src/__tests__/auth-core.spec.ts',
];

const DOT_ESCAPED = String.raw`'./errors/`;
const DOT_REPLACE = String.raw`'../errors/`;
const PWD_ESCAPED = String.raw`'./password/`;
const PWD_REPLACE = String.raw`'../password/`;
const JWT_ESCAPED = String.raw`'./jwt/`;
const JWT_REPLACE = String.raw`'../jwt/`;

for (const f of files) {
  let c = readFileSync(f, 'utf8');
  let changed = false;
  if (c.includes(DOT_ESCAPED)) {
    c = c.replace(new RegExp(DOT_ESCAPED.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), DOT_REPLACE);
    changed = true;
  }
  if (c.includes(PWD_ESCAPED)) {
    c = c.replace(new RegExp(PWD_ESCAPED.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), PWD_REPLACE);
    changed = true;
  }
  if (c.includes(JWT_ESCAPED)) {
    c = c.replace(new RegExp(JWT_ESCAPED.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), JWT_REPLACE);
    changed = true;
  }
  if (changed) {
    writeFileSync(f, c, 'utf8');
    console.log('Fixed:', f);
  } else {
    console.log('No change needed:', f);
  }
}