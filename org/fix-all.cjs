const fs = require("fs")
const path = require("path")

const ROOT = "Amenses-PulseOp/org"

const fixes = [
  {
    file: "libs/auth/tsconfig.lib.json",
    fix: (content) => content.replace("././tsconfig.base.json", "../../tsconfig.base.json"),
  },
  {
    file: "libs/data-access/tsconfig.lib.json",
    fix: (content) => content.replace("././tsconfig.base.json", "../../tsconfig.base.json"),
  },
  {
    file: "libs/data-access/src/prisma/client.ts",
    fix: (content) => content.replace("? New PrismaClient", "?? new PrismaClient"),
  },
  {
    file: "libs/data-access/src/prisma/tenant-extension.ts",
    fix: (content) =>
      content
        .replace("{.args,", "{ ...args,")
        .replace("args.where? {}", "args.where ?? {}")
        .replace("Record<string, any>", "any"),
  },
  {
    file: "libs/auth/src/__tests__/auth-core.spec.ts",
    fix: (content) =>
      content
        .replace("./password/argon2.service", "../password/argon2.service")
        .replace("./jwt/jwt.service", "../jwt/jwt.service")
        .replace("./errors/auth-errors", "../errors/auth-errors"),
  },
]

let fixed = 0
for (const entry of fixes) {
  const fp = path.join(ROOT, entry.file)
  const original = fs.readFileSync(fp, "utf8")
  const updated = entry.fix(original)
  if (updated !== original) {
    fs.writeFileSync(fp, updated)
    console.log("FIXED:", entry.file)
    fixed++
  } else {
    console.log("SKIP (no change):", entry.file)
  }
}

console.log("Done. Fixed", fixed, "files.")