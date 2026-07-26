const fs = require('fs');

const files = [
  'libs/auth/src/jwt/jwt.service.ts',
  'libs/auth/src/session/session.service.ts',
  'libs/auth/src/__tests__/auth-core.spec.ts',
];

for (const filePath of files) {
  try {
    let content = fs.readFileSync(filePath, 'utf8');
    let modified = false;

    if (content.includes("'./errors/")) {
      content = content.replace(/'\.\/errors\//g, "'../errors/");
      modified = true;
    }
    if (content.includes("'./password/")) {
      content = content.replace(/'\.\/password\//g, "'../password/");
      modified = true;
    }
    if (content.includes("'./jwt/")) {
      content = content.replace(/'\.\/jwt\//g, "'../jwt/");
      modified = true;
    }

    if (modified) {
      fs.writeFileSync(filePath, content, 'utf8');
      console.log('FIXED: ' + filePath);
    } else {
      console.log('OK:    ' + filePath + ' - no changes needed');
    }
  } catch (err) {
    console.error('ERROR: ' + filePath + ' - ' + err.message);
  }
}