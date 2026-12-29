import { templates } from "../src/templates.ts";
import { writeFileSync } from "node:fs";
const save = (file: string, value: unknown) =>
  writeFileSync(
    "docs/" + file + ".json",
    JSON.stringify(value, null, 2) + "\n",
  );
save("example", templates[0][0]);
const endpoints = [
  "GET health",
  "POST register",
  "POST login",
  "POST reset",
  "POST logout",
  "DELETE history",
  "POST logout-others",
  "GET security",
  "POST import",
  "DELETE flows/{id}/key",
  "GET me",
  "GET templates",
  "GET integrations",
  "GET stats",
  "GET effects",
  "POST validate",
  "POST test",
  "GET flows",
  "POST flows",
  "GET flows/{id}",
  "PUT flows/{id}",
  "DELETE flows/{id}",
  "GET flows/{id}/versions",
  "POST flows/{id}/versions",
  "DELETE flows/{id}/versions",
  "POST flows/{id}/duplicate",
  "POST flows/{id}/key",
  "POST flows/{id}/run",
  "GET runs",
  "GET runs/{id}",
  "GET runs/{id}/logs",
  "POST runs/{id}/retry",
  "POST runs/{id}/cancel",
  "POST hooks/{id}",
];
const paths: Record<string, Record<string, unknown>> = {};
const item = endpoints.map((name) => {
  const [method, path] = name.split(" "),
    auth = ["login", "register", "reset"].includes(path);
  const example =
    path === "history"
      ? { confirm: "clear-completed" }
      : path === "import"
        ? { flows: [templates[0][0]] }
        : path.endsWith("/versions")
          ? method === "DELETE"
            ? { id: "{{versionId}}" }
            : { name: "Original rules" }
          : auth
            ? {
                email: "{{email}}",
                password: "{{password}}",
                ...(path === "reset" ? { recovery: "{{recovery}}" } : {}),
              }
            : path === "test"
              ? { node: templates[0][0].nodes[1], input: { amount: 11000 } }
              : path === "validate" ||
                  (path === "flows" && method === "POST") ||
                  method === "PUT"
                ? templates[0][0]
                : path.endsWith("/run")
                  ? { input: { name: "Aria", amount: 5000 } }
                  : path.startsWith("hooks")
                    ? { name: "Aria", amount: 13000 }
                    : {};
  const body = method === "DELETE" || method === "POST" || method === "PUT",
    hook = path.startsWith("hooks");
  const status =
    hook || path.endsWith("/run") || path.endsWith("/retry")
      ? "202"
      : name === "POST flows/{id}/versions" ||
          path.endsWith("/duplicate") ||
          name === "POST flows" ||
          name === "POST import"
        ? "201"
        : "200";
  (paths["/" + path] ??= {})[method.toLowerCase()] = {
    summary: name,
    security: hook
      ? [{ bearer: [] }]
      : auth || ["templates", "health", "integrations"].includes(path)
        ? []
        : [{ cookie: [] }],
    parameters: path.includes("{id}")
      ? [{ name: "id", in: "path", required: true, schema: { type: "string" } }]
      : ["GET flows", "GET runs"].includes(name)
        ? [
            {
              name: "offset",
              in: "query",
              schema: { type: "integer", minimum: 0 },
            },
          ]
        : [],
    requestBody: body
      ? {
          required: true,
          content: {
            "application/json": { schema: { type: "object" }, example },
          },
        }
      : undefined,
    responses: {
      [status]: { description: "JSON result" },
      default: { description: "JSON error with error property" },
    },
  };
  return {
    name,
    request: {
      method,
      url: "{{base}}/" + path.replace("{id}", "{{id}}"),
      header: [
        { key: "Content-Type", value: "application/json" },
        ...(hook ? [{ key: "Authorization", value: "Bearer {{key}}" }] : []),
      ],
      body: body ? { mode: "raw", raw: JSON.stringify(example) } : undefined,
    },
  };
});
save("openapi", {
  openapi: "3.0.3",
  info: { title: "FlowForge", version: "0.4.0" },
  servers: [{ url: "http://127.0.0.1:4080/api" }],
  components: {
    securitySchemes: {
      cookie: { type: "apiKey", in: "cookie", name: "sid" },
      bearer: { type: "http", scheme: "bearer" },
    },
  },
  paths,
});
save("flowforge.postman_collection", {
  info: {
    name: "FlowForge local",
    schema:
      "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  variable: [{ key: "base", value: "http://127.0.0.1:4080/api" }],
  item,
});
