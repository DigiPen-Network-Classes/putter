import { countTests, calculateScore } from './results.js';

test('counts the tests declared in an item', () => {
    const item = { event: [
        { listen: 'prerequest', script: { exec: ['pm.environment.set("a", 1);'] } },
        { listen: 'test', script: { exec: ['pm.test("one", function() {', '});', 'pm.test("two", () => {});'] } }
    ]};
    expect(countTests(item)).toBe(2);
});

test('does not count commented out tests', () => {
    const item = { event: [{ listen: 'test', script: { exec: ['// pm.test("old", () => {});', 'pm.test("one", () => {});'] } }] };
    expect(countTests(item)).toBe(1);
});

test('an item without events has no tests', () => {
    expect(countTests({})).toBe(0);
});

test('scales the score to the points available', () => {
    expect(calculateScore(97, 97, 75)).toBe(75);
    expect(calculateScore(0, 97, 75)).toBe(0);
    expect(calculateScore(50, 100, 75)).toBe(37.5);
    expect(calculateScore(80, 97, 75)).toBe(61.9);
});

test('never rounds up to full points when a test failed', () => {
    expect(calculateScore(9999, 10000, 75)).toBe(74.9);
});

test('no tests means no points', () => {
    expect(calculateScore(0, 0, 75)).toBe(0);
});
