// The only place the server reads the current time.
// When TOOLSHED_TEST=1, a request may send "x-test-now: <ISO time>" to set the
// time for that request (used by tests). Otherwise the header is ignored.
export function now(req) {
  if (process.env.TOOLSHED_TEST === '1' && req && req.headers) {
    const header = req.headers['x-test-now'];
    if (header) {
      const parsed = new Date(header);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
  }
  return new Date();
}
