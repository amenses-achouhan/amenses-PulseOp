const fs = require('fs');
const path = require('path');

const files = [
  'libs/auth/src/jwt/jwt.service.ts',
  'libs/auth/src/session/session.service.ts',
  'libs/auth/src/__tests__/auth-core.spec.ts',
];

for (const f of files) {
  let c = fs.readFileSync(f, 'utf8');
  c = c.replaceAll("'./errors/", "'../errors/");
  c = c.replaceAll("'./password/", "'../password/");
  c = c.replaceAll("'./jwt/", "'../jwt/");
  fs.writeFileSync(f, c);
  console.log('Fixed:', f);
}