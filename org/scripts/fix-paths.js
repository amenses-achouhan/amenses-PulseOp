const fs = require('fs');
const files = [
  'libs/auth/src/jwt/jwt.service.ts',
  'libs/auth/src/session/session.service.ts',
  'libs/auth/src/__tests__/auth-core.spec.ts'
];
for (const f of files) {
  let c = fs.readFileSync(f, 'utf8');
  c = c.replace(/'\.\/errors\//g, "'../errors/");
  c = c.replace(/'\.\/password\//g, "'../password/");
  c = c.replace(/'\.\/jwt\//g, "'../jwt/");
  fs.writeFileSync(f, c, 'utf8');
  console.log('Fixed import paths in:', f);
}