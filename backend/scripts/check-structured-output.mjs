import assert from "node:assert/strict";
import { getStructuredResult, isStructuredOutput, normalizeStructuredOutput } from "../../shared/ai/structured-output.ts";
import { normalizeOrigin } from "../../shared/security/embed-utils.ts";

const country = { countries: [{ name: "Canada", code: "CA", score: 90, description: "Good fit.", tags: ["Research"] }] };
assert.equal(isStructuredOutput("country", country), true);
assert.deepEqual(getStructuredResult({ data: country }, "countries"), country.countries);

const cost = {
  tuition: "Varies", accommodation: "Varies", living: "Varies", insurance: "Varies",
  visa: "Varies", travel: "Varies", other: "Varies", total: "Varies", aiAnalysis: "Verify costs.",
  budgetStatus: { label: "Needs review", description: "Compare official estimates." },
};
assert.equal(isStructuredOutput("cost", cost), true);
assert.deepEqual(getStructuredResult({ data: cost }, "data"), cost);
assert.equal(isStructuredOutput("country", { countries: [{ name: "Missing fields" }] }), false);

const usaUniversity = { universities: [{ name: "Example", shortName: "EX", country: "USA", location: "Boston, USA", ranking: "Verify current ranking", tuition: "Check official tuition page", match: 80, type: "University", highlights: ["Example"] }] };
normalizeStructuredOutput("university", usaUniversity, { country: "United States" });
assert.equal(usaUniversity.universities.length, 1);

assert.equal(normalizeOrigin("https://client.example/path"), "https://client.example");
assert.equal(normalizeOrigin("http://client.example"), null);
assert.equal(normalizeOrigin("http://localhost:3000/path"), "http://localhost:3000");

console.log("Structured AI contracts passed.");
