import { describeRequestError } from './request-error.js';

test('suggests checking the server when the connection is refused', () => {
    expect(describeRequestError({ code: 'ECONNREFUSED' })).toContain('Is the server running');
});

test('recognizes a refused connection inside an aggregate Axios cause', () => {
    const cause = new AggregateError([{ code: 'ENETUNREACH' }, { code: 'ECONNREFUSED' }]);
    expect(describeRequestError({ cause })).toContain('Is the server running');
});

test('keeps unrelated request errors intact', () => {
    const err = new Error('Request failed with status code 500');
    expect(describeRequestError(err)).toBe(String(err));
});
