// Totals and scores, for running a whole collection without stopping at the first failure.

// How many tests does this item declare? Counted from the script text, because
// if the request fails or the script crashes, some tests never get to run.
export function countTests(item) {
    return (item.event ?? [])
        .filter(event => event.listen === 'test')
        .flatMap(event => event.script.exec)
        .filter(line => !line.trim().startsWith('//'))
        .reduce((count, line) => count + (line.match(/\bpm\.test\(/g) ?? []).length, 0);
}

// Scale passed/total to the points available, to one decimal place.
// Anything short of a perfect run stays below full points.
export function calculateScore(passed, total, points) {
    if (total === 0) {
        return 0;
    }
    if (passed === total) {
        return points;
    }
    const score = Math.round((passed / total) * points * 10) / 10;
    return score < points ? score : Math.round((points - 0.1) * 10) / 10;
}
