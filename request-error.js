// Node may combine several failed connection attempts (e.g. IPv6 and IPv4).
export function describeRequestError(err) {
    const cause = err.cause ?? err;
    if (err.code === 'ECONNREFUSED' || cause.code === 'ECONNREFUSED' ||
        cause.errors?.some(e => e.code === 'ECONNREFUSED')) {
        return 'Connection refused (ECONNREFUSED). Is the server running at the specified address and port?';
    }
    return String(err);
}
