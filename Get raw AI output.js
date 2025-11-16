// Get raw AI output
let aiText = $json.text;

// 1. Remove the leading "json" or "```json" or any accidental prefix
aiText = aiText
  .replace(/^\"?json/i, "")      // remove "json"
  .replace(/^\"?```json/i, "")   // remove ```json
  .replace(/```$/, "")           // remove ending ```
  .trim();

// 2. Remove surrounding quotes if the whole JSON is inside ""
if (aiText.startsWith('"') && aiText.endsWith('"')) {
  aiText = aiText.slice(1, -1);
}

// 3. Replace escaped quotes \" → "
aiText = aiText.replace(/\\"/g, '"');

// 4. Now try to parse cleaned JSON
let classification;
try {
  classification = JSON.parse(aiText);
} catch (error) {
  throw new Error("CLEANED AI output but still invalid JSON: " + aiText);
}

// 5. Return clean object
return {
  json: classification
};
