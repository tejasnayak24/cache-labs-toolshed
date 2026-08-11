// Small helpers shared by the route files.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(400, message);
export const unauthorized = (message = 'Please sign in first.') => new HttpError(401, message);
export const forbidden = (message = 'You are not allowed to do that.') => new HttpError(403, message);
export const notFound = (message = 'Not found.') => new HttpError(404, message);
export const conflict = (message) => new HttpError(409, message);

export async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) throw badRequest('The request is too large.');
    chunks.push(chunk);
  }
  if (size === 0) return {};
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw badRequest('The request body is not valid JSON.');
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('The request body must be a JSON object.');
  }
  return body;
}

function decodePart(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    throw notFound();
  }
}

export function send(res, status, body) {
  const text = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, authorization, x-test-now',
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  });
  res.end(text);
}

// A tiny router: route('POST', '/api/x/:id', { auth: 'staff' }, handler)
export function createRouter() {
  const routes = [];
  return {
    add(method, pattern, options, handler) {
      const names = [];
      const regex = new RegExp(
        '^' + pattern.replace(/:([a-zA-Z]+)/g, (_, name) => { names.push(name); return '([^/]+)'; }) + '/?$',
      );
      routes.push({ method, regex, names, auth: options.auth, handler });
    },
    match(method, pathname) {
      let pathMatched = false;
      for (const route of routes) {
        const m = route.regex.exec(pathname);
        if (!m) continue;
        pathMatched = true;
        if (route.method !== method) continue;
        const params = {};
        route.names.forEach((name, i) => { params[name] = decodePart(m[i + 1]); });
        return { route, params };
      }
      return { route: null, pathMatched };
    },
  };
}
