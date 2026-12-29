const sensitive = new Set([
  "password",
  "passwd",
  "passphrase",
  "apikey",
  "authorization",
  "cookie",
  "setcookie",
  "token",
  "accesstoken",
  "refreshtoken",
  "clientsecret",
  "secret",
  "privatekey",
  "recoverycode",
  "sessionid",
  "otp",
  "bearertoken",
]);
const normalized = (key: string) =>
  key.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
const reserved = new Set(["__proto__", "constructor", "prototype"]);
export const privacyWarning =
  "Remove credential fields and use fictional data before saving.";
export function inspectData(data: unknown) {
  const stack: [unknown, number][] = [[data, 0]];
  let entries = 0;
  while (stack.length) {
    const [value, depth] = stack.pop()!;
    if (depth > 36 || ++entries > 24000)
      throw Error("Data structure exceeds limits");
    if (typeof value === "string") {
      if (
        /\bBearer\s+[a-z0-9._~+/-]{10,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i.test(
          value,
        )
      )
        throw Error(privacyWarning);
      if (/^\s*[[{]/.test(value)) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(value);
        } catch {
          continue;
        }
        stack.push([parsed, depth + 1]);
      }
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) {
        if (reserved.has(k)) throw Error("Reserved property name");
        if (
          sensitive.has(normalized(k)) ||
          (k === "field" &&
            typeof v === "string" &&
            sensitive.has(normalized(v)))
        )
          throw Error(privacyWarning);
        stack.push([v, depth + 1]);
      }
    }
  }
}
export function safeError(e: unknown) {
  if (e instanceof SyntaxError)
    return "Invalid JSON. Check the input and mappings.";
  return e instanceof Error ? e.message.slice(0, 160) : "Operation failed";
}
