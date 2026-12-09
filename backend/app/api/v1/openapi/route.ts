import { NextResponse } from "next/server";
import { withRequestLog } from "@/lib/security/request-log";

const errorResponse = { $ref: "#/components/responses/Error" };

export const GET = withRequestLog(function GET() {
  return NextResponse.json({
    openapi: "3.1.0",
    info: {
      title: "Future Atlas client API",
      version: "2026-12-09",
      description: "Study-abroad AI. Call from your server with an FA_AiT_ API key. No credits: fair rate limits and a request queue apply. On 429/503, wait Retry-After seconds and retry once.",
    },
    servers: [{ url: "/" }],
    paths: {
      "/api/v1/sessions": {
        post: {
          summary: "Create a 15-minute session token for one of your users (embedded tools)",
          description: "Server-only: refused if sent from a browser. The token lets that user run the embedded tools on `origin`, which must be on the key.",
          security: [{ apiKey: [] }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["userId", "origin"], properties: { userId: { type: "string", maxLength: 128 }, origin: { type: "string", format: "uri" } } } } },
          },
          responses: { "200": { description: "{ token, expiresAt, requestId }" }, "400": errorResponse, "401": errorResponse, "403": errorResponse, "429": errorResponse },
        },
      },
      "/api/v1/guidance": {
        post: {
          summary: "Send a student's request to be contacted by a counsellor (contact form)",
          description: "Same as the website's Get guidance form. Send only with the student's consent. 200 = delivered; 202 = accepted and stored, delivery pending. Up to 60 a minute per key.",
          security: [{ apiKey: [] }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["firstName", "lastName", "email", "phone", "educationLevel", "school"], properties: {
              firstName: { type: "string", maxLength: 255 }, lastName: { type: "string", maxLength: 255 }, email: { type: "string", format: "email" },
              phone: { type: "string", maxLength: 20 }, educationLevel: { type: "string", enum: ["School", "College", "Undergraduate", "Postgraduate", "Other"] },
              school: { type: "string", maxLength: 255 }, country: { type: "string" }, university: { type: "string" }, course: { type: "string" },
              referrer: { type: "string", format: "uri" },
            } } } },
          },
          responses: { "200": { description: "{ ok: true, requestId }" }, "202": { description: "{ ok: true, queued: true, requestId }" }, "400": errorResponse, "401": errorResponse, "403": errorResponse, "429": errorResponse, "503": errorResponse },
        },
      },
      "/api/v1/ai": {
        post: {
          summary: "Generate a study-abroad answer",
          security: [{ apiKey: [] }],
          parameters: [
            { in: "header", name: "X-End-User-Id", required: false, schema: { type: "string", maxLength: 128 }, description: "Your id for the student. Recommended: limits (one request at a time, 10 per minute) then apply per student, so many students can use the API at once." },
          ],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/AIRequest" } } },
          },
          responses: {
            "200": { description: "Completed answer. Structured modes return data. Mentor returns response." },
            "400": errorResponse,
            "401": errorResponse,
            "403": errorResponse,
            "413": errorResponse,
            "429": errorResponse,
            "502": errorResponse,
            "503": errorResponse,
          },
        },
      },
      "/api/v1/health": {
        get: {
          summary: "Readiness check that does not call the model",
          responses: { "200": { description: "Ready" }, "503": { description: "Degraded" } },
        },
      },
      "/api/v1/openapi": {
        get: { summary: "This document", responses: { "200": { description: "OpenAPI 3.1 document" } } },
      },
    },
    components: {
      securitySchemes: {
        apiKey: {
          type: "apiKey",
          in: "header",
          name: "X-API-Key",
          description: "Secret API key from the API keys page. Starts with FA_AiT_. Server-side only.",
        },
      },
      schemas: {
        AIRequest: {
          type: "object",
          required: ["mode", "message"],
          properties: {
            mode: { enum: ["mentor", "cost", "country", "eligibility", "scholarship", "university"] },
            message: { type: "string", minLength: 1, maxLength: 8000 },
            inputs: { type: "object" },
            responseFormat: { enum: ["structured"] },
            history: { type: "array", maxItems: 6 },
            stream: { type: "boolean" },
          },
        },
        Error: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                retryable: { type: "boolean" },
                retryAfter: { type: "integer" },
                requestId: { type: "string" },
              },
            },
          },
        },
      },
      responses: {
        Error: {
          description: "Request failed",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
        },
      },
    },
  });
});
