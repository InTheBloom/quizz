// shuffle-choices.mjs
import fs from "fs";

const inputPath = process.argv[2] ?? "probleminfo.json";
const outputPath = process.argv[3] ?? "probleminfo-shuffled.json";

const data = JSON.parse(fs.readFileSync(inputPath, "utf8"));

const includeQ0 = false; // q0も混ぜたいなら true にする

function randInt(n) {
    return Math.floor(Math.random() * n);
}

function shuffleBySwap(problem, key) {
    if (!Array.isArray(problem.choices)) {
        throw new Error(`${key}: choices is not an array`);
    }

    if (!Number.isInteger(problem.correct)) {
        throw new Error(`${key}: correct is not an integer`);
    }

    const n = problem.choices.length;

    if (problem.correct < 0 || n <= problem.correct) {
        throw new Error(`${key}: correct index is out of range`);
    }

    const oldCorrect = problem.correct;
    const newCorrect = randInt(n);

    const correctText = problem.choices[oldCorrect];

    [problem.choices[oldCorrect], problem.choices[newCorrect]] =
        [problem.choices[newCorrect], problem.choices[oldCorrect]];

    problem.correct = newCorrect;

    if (problem.choices[problem.correct] !== correctText) {
        throw new Error(`${key}: internal error: correct answer moved incorrectly`);
    }

    return newCorrect;
}

const count = [0, 0, 0, 0];

const start = includeQ0 ? 0 : 1;
const end = data.problemcount ?? 25;

for (let i = start; i <= end; i++) {
    const key = `q${i}`;
    const problem = data[key];

    if (!problem) {
        throw new Error(`${key}: problem not found`);
    }

    const newCorrect = shuffleBySwap(problem, key);

    if (newCorrect < count.length) {
        count[newCorrect]++;
    }
}

fs.writeFileSync(outputPath, JSON.stringify(data, null, 4) + "\n");

console.log(`wrote: ${outputPath}`);
console.log("correct index distribution:", count);
