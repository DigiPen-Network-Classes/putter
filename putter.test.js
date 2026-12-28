import { spawnSync } from 'node:child_process';

function run(...args) {
    return spawnSync(process.execPath, ['putter.js', 'run', ...args], { encoding: 'utf8' });
}

test('points to the Postman collection when given JavaScript source', () => {
    const result = run('variables.js');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('Postman collection JSON');
    expect(result.stdout).toContain('node putter run examples/CS261_Assignment2_Postman.json');
    expect(result.stdout).not.toContain('SyntaxError');
});

test('keeps the JSON error available in verbose mode', () => {
    const result = run('--verbose', 'variables.js');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('Postman collection JSON');
    expect(result.stdout).toContain('SyntaxError');
});

test('does not report a missing file as malformed JSON', () => {
    const result = run('missing-collection.json');

    expect(result.status).toBe(1);
    expect(result.stdout).toContain('ENOENT');
    expect(result.stdout).not.toContain('Postman collection JSON');
});
