const fs = require("fs")

const tsconfigContent = `{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": ".",
    "outDir": "dist",
    "types": ["node"],
    "emitDeclarationOnly": false
  },
  "include": [
    "src/**/*.ts"
  ],
  "exclude": [
    "**/*.spec.ts",
    "dist/**/*"
  ]
}
`

// Write auth tsconfig
fs.writeFileSync("libs/auth/tsconfig.lib.json", tsconfigContent)
console.log("Wrote libs/auth/tsconfig.lib.json")

// Write data-access tsconfig
fs.writeFileSync("libs/data-access/tsconfig.lib.json", tsconfigContent)
console.log("Wrote libs/data-access/tsconfig.lib.json")

// Verify
for (const f of ["libs/auth/tsconfig.lib.json", "libs/data-access/tsconfig.lib.json"]) {
  const content = fs.readFileSync(f, "utf8")
  if (content.includes("../../tsconfig.base.json")) {
    console.log(`  ${f}: OK (contains ../../tsconfig.base.json)`)
  } else {
    console.log(`  ${f}: FAILED - got ${JSON.stringify(content.slice(0, 60))}`)
  }
}

// Fix client.ts
let c = fs.readFileSync("libs/data-access/src/prisma/client.ts", "utf8")
c = c.replace("? New PrismaClient", "?? new PrismaClient")
fs.writeFileSync("libs/data-access/src/prisma/client.ts", c)
console.log("Fixed client.ts")

// Fix tenant-extension.ts - {.args, => { ...args, and args.where? => args.where ??
c = fs.readFileSync("libs/data-access/src/prisma/tenant-extension.ts", "utf8")
c = c.replace("{.args,", "{ ...args,")
c = c.replace("args.where? {}", "args.where ?? {}")
c = c.replace("Record<string, any>", "string")
fs.writeFileSync("libs/data-access/src/prisma/tenant-extension.ts", c)
console.log("Fixed tenant-extension.ts")

// Fix auth test imports
c = fs.readFileSync("libs/auth/src/__tests__/auth-core.spec.ts", "utf8")
c = c.replace("'.password/argon2.service'", "'../password/argon2.service'")
c = c.replace("'.jwt/jwt.service'", "'../jwt/jwt.service'")
c = c.replace("'.errors/auth-errors'", "'../errors/auth-errors'")
fs.writeFileSync("libs/auth/src/__tests__/auth-core.spec.ts", c)
console.log("Fixed auth test imports")

console.log("DONE - all fixes applied")