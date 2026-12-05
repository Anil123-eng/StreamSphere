// Minimal OpenAPI 3.1 description of the StreamSphere API (Assessment 13).
// Served at GET /api/openapi.json and rendered by Swagger UI at /api/docs.
export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'StreamSphere API',
    version: '1.0.0',
    description:
      'OTT streaming platform REST API: catalog, upload, processing status, playback authorization, subscriptions, playlists, and watch history. All responses use a consistent envelope `{ ok, data }` or `{ ok:false, error:{ code, message, details } }`.',
  },
  servers: [{ url: 'http://localhost:3000' }],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          ok: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: { code: { type: 'string' }, message: { type: 'string' }, details: {} },
          },
          requestId: { type: 'string' },
        },
      },
      Content: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          title: { type: 'string' },
          slug: { type: 'string' },
          type: { type: 'string', enum: ['MOVIE', 'SERIES', 'EPISODE'] },
          status: { type: 'string', enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] },
          genre: { type: 'string' },
          releaseYear: { type: 'integer' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: { summary: 'Liveness', responses: { 200: { description: 'OK' } } },
    },
    '/ready': {
      get: { summary: 'Readiness (checks DB)', responses: { 200: { description: 'Ready' }, 503: { description: 'Not ready' } } },
    },
    '/api/auth/register': {
      post: {
        summary: 'Register a viewer',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'name'],
                properties: { email: { type: 'string' }, password: { type: 'string' }, name: { type: 'string' } },
              },
            },
          },
        },
        responses: { 201: { description: 'Created' }, 400: { description: 'Validation error' }, 409: { description: 'Conflict' } },
      },
    },
    '/api/auth/login': {
      post: { summary: 'Login', responses: { 200: { description: 'Tokens' }, 401: { description: 'Invalid credentials' } } },
    },
    '/api/auth/refresh': {
      post: { summary: 'Refresh access token', responses: { 200: { description: 'New tokens' }, 401: { description: 'Revoked/invalid' } } },
    },
    '/api/auth/me': {
      get: { summary: 'Current user', security: [{ bearerAuth: [] }], responses: { 200: { description: 'User' }, 401: { description: 'Unauthorized' } } },
    },
    '/api/catalog': {
      get: {
        summary: 'List published content (search/filter/paginate)',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'type', in: 'query', schema: { type: 'string' } },
          { name: 'genre', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { 200: { description: 'Paginated content' } },
      },
      post: { summary: 'Create content (editor/admin)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' }, 403: { description: 'Forbidden' } } },
    },
    '/api/catalog/{idOrSlug}': {
      get: { summary: 'Get published content', parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Content' }, 404: { description: 'Not found' } } },
    },
    '/api/assets/upload': {
      post: {
        summary: 'Upload a source asset (media ops/editor/admin)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: { type: 'object', properties: { contentId: { type: 'string' }, file: { type: 'string', format: 'binary' } } } } },
        },
        responses: { 201: { description: 'Uploaded + job queued' } },
      },
    },
    '/api/playback/sessions': {
      post: {
        summary: 'Authorize and start a playback session (enforces entitlement + device limit)',
        security: [{ bearerAuth: [] }],
        responses: {
          201: { description: 'Session + short-lived playback token' },
          402: { description: 'Active subscription required / expired' },
        },
      },
    },
    '/api/playback/media/{sessionId}': {
      get: {
        summary: 'Re-authorize and return a short-lived signed media URL (re-checks DB on every call)',
        parameters: [
          { name: 'sessionId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'x-playback-token', in: 'header', required: true, schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Signed URL' }, 401: { description: 'Expired/revoked session' }, 402: { description: 'Subscription expired' } },
      },
    },
    '/api/subscriptions': {
      post: { summary: 'Create subscription (sandbox checkout)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Subscription' } } },
    },
    '/api/subscriptions/me': {
      get: { summary: 'My subscriptions', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Subscriptions' } } },
    },
    '/api/playlists': {
      get: { summary: 'My playlists', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Playlists' } } },
      post: { summary: 'Create playlist', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Created' } } },
    },
    '/api/watch/progress': {
      put: { summary: 'Upsert watch progress', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Progress' } } },
      get: { summary: 'My watch progress', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Progress' } } },
    },
  },
} as const;