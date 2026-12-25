import { API_ERRORS } from './api-error';

type Content = Record<string, { schema?: object; example?: unknown }>;
type ApiResponse = { description: string; headers?: Record<string, object>; content?: Content };
type Operation = {
  operationId: string;
  summary: string;
  description: string;
  tags: string[];
  /** Left out means the session cookie is needed; an empty list means it is not. */
  security?: [];
  parameters?: { name: string; in: 'path' | 'query'; required: boolean; description: string; schema: object }[];
  responses: Record<string, ApiResponse>;
};

const json = (schema: object): Content => ({ 'application/json': { schema } });
const failed = (description: string): ApiResponse => ({ description, content: json({ $ref: '#/components/schemas/Error' }) });
const signedOut = failed('No session cookie was sent, or it has expired.');
const id = (name: string, description: string) => ({
  name,
  in: 'path' as const,
  required: true,
  description,
  schema: { type: 'string', format: 'uuid' },
});

const paths: Record<string, { get: Operation }> = {
  '/api/version': {
    get: {
      operationId: 'getVersion',
      summary: 'Which build is running',
      description: 'The id of the build now serving the site. It changes when a new version goes out. No login needed.',
      tags: ['Site'],
      security: [],
      responses: {
        '200': {
          description: 'The build id, or an empty string when it cannot be read.',
          content: json({ type: 'object', required: ['build'], properties: { build: { type: 'string' } } }),
        },
      },
    },
  },
  '/api/export': {
    get: {
      operationId: 'exportLab',
      summary: 'Download the lab’s records as a zip',
      description:
        'CSV files for the records, protocols as text, and the uploaded files up to a total of 500 MB. Files past that are listed in files.csv but not included. Direct messages are left out, and so is anything the person exporting cannot see. Owners and admins only. Each account can export three times an hour.',
      tags: ['Lab'],
      responses: {
        '200': { description: 'The zip, sent as a download.', content: { 'application/zip': {} } },
        '401': signedOut,
        '403': failed('The account is a member of the lab, not an owner or admin.'),
        '429': {
          ...failed('Three exports were already started this hour.'),
          headers: { 'Retry-After': { description: 'How many seconds to wait.', schema: { type: 'integer' } } },
        },
      },
    },
  },
  '/api/activity': {
    get: {
      operationId: 'exportActivity',
      summary: 'Download the activity log as CSV',
      description:
        'Who added or changed what, newest first, up to 5,000 entries. The columns are When (UTC), Who, Did, What, Name and Detail. Owners and admins only.',
      tags: ['Lab'],
      parameters: [
        {
          name: 'person',
          in: 'query',
          required: false,
          description: 'The user id of one person, to get only their entries. A value that is not shaped like an id is ignored and everyone’s entries are returned.',
          schema: { type: 'string', format: 'uuid' },
        },
      ],
      responses: {
        '200': { description: 'The CSV, sent as a download.', content: { 'text/csv': { schema: { type: 'string' } } } },
        '401': signedOut,
        '403': failed('The account is a member of the lab, not an owner or admin.'),
      },
    },
  },
  '/api/files/{fileId}': {
    get: {
      operationId: 'getFile',
      summary: 'Get a file',
      description:
        'The file’s contents, for any role that can see it. PNG, JPEG, GIF, WebP, PDF, MP4, WebM and QuickTime files are sent to open in place, and every other type as a download. An attachment that is a link redirects to its address.',
      tags: ['Files'],
      parameters: [
        id('fileId', 'The file’s id.'),
        {
          name: 'download',
          in: 'query',
          required: false,
          description: 'When present, with any value or none, the file is always sent as a download.',
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': { description: 'The file. Its content type follows from its filename extension.', content: { '*/*': {} } },
        '302': {
          description: 'The attachment is a link.',
          headers: { Location: { description: 'The address it links to, usually on another site.', schema: { type: 'string', format: 'uri' } } },
        },
        '400': failed('The attachment is a link that is not a usable http or https address.'),
        '401': signedOut,
        '404': failed('No such file in this lab, or this account cannot see it, or the attachment has no content.'),
        '410': {
          description: 'The record exists but the file is no longer stored. This one is plain text, because people open these links in a browser.',
          content: { 'text/plain': { schema: { type: 'string' } } },
        },
      },
    },
  },
  '/api/files/{fileId}/preview': {
    get: {
      operationId: 'previewFile',
      summary: 'Get the opening text of a file',
      description:
        'Up to the first 1,500 characters of a TXT, MD, CSV, TSV, JSON, XLSX, DOCX or PPTX file, for any role that can see it.',
      tags: ['Files'],
      parameters: [id('fileId', 'The file’s id.')],
      responses: {
        '200': {
          description: 'The text, or null when the file is a link, another type, empty or unreadable.',
          content: json({ type: 'object', required: ['text'], properties: { text: { type: ['string', 'null'], maxLength: 1500 } } }),
        },
        '401': signedOut,
        '404': failed('No such file in this lab, or this account cannot see it.'),
      },
    },
  },
  '/api/docs/{fileId}/docx': {
    get: {
      operationId: 'exportDocument',
      summary: 'Download a document as Word',
      description: 'A document written in Labhinge, as a .docx file, for any role that can see it. Uploaded files are not documents and return 404 here.',
      tags: ['Files'],
      parameters: [id('fileId', 'The document’s id.')],
      responses: {
        '200': {
          description: 'The Word file, sent as a download.',
          content: { 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {} },
        },
        '401': signedOut,
        '404': failed('No such document in this lab, or this account cannot see it.'),
        '410': failed('The record exists but the document’s text is no longer stored.'),
      },
    },
  },
  '/api/updates/{updateId}/pptx': {
    get: {
      operationId: 'exportUpdate',
      summary: 'Download a research update as PowerPoint',
      description:
        'The update as last saved, as a .pptx file, for any role that can see it. It has a chart when one of the update’s experiments has a table that can be plotted. Every current plan includes this.',
      tags: ['Updates'],
      parameters: [id('updateId', 'The research update’s id.')],
      responses: {
        '200': {
          description: 'The PowerPoint file, sent as a download.',
          content: { 'application/vnd.openxmlformats-officedocument.presentationml.presentation': {} },
        },
        '401': signedOut,
        '402': failed('The lab’s plan does not include PowerPoint export.'),
        '404': failed('No such update in this lab, or this account cannot see it.'),
      },
    },
  },
  '/api/calendar/{token}': {
    get: {
      operationId: 'getCalendar',
      summary: 'Subscribe to a lab calendar',
      description:
        'An iCalendar feed of the lab’s events and task deadlines, from 60 days ago to 365 days ahead, for calendar apps. No login needed: the token in the address is the credential, so anyone who has the address can read the calendar. Keep it secret. Making a new link on the Calendar page switches off the old one.',
      tags: ['Calendar'],
      security: [],
      parameters: [
        {
          name: 'token',
          in: 'path',
          required: true,
          description: 'The secret token from the link on the Calendar page. It may end in .ics.',
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': { description: 'The calendar.', content: { 'text/calendar': { schema: { type: 'string' } } } },
        '404': failed('The link has been replaced or switched off, or never existed.'),
      },
    },
  },
};

/**
 * The read-only endpoints a customer can rely on, as OpenAPI 3.1. The write
 * endpoints belong to the site's own pages and change with them, so they are
 * left out. /developers is drawn from this too.
 */
export function openApiSpec(baseUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Labhinge API',
      version: '1.0.0',
      description:
        'Read-only addresses for downloading a lab’s own records from Labhinge. They use the same login as the website: log in with a browser at /login and send the session cookie. There are no API keys, and there is no OAuth, SDK, command line tool, MCP server or webhooks for customers. An account in several labs reads the one last selected on the website. There is one version of this API and its address carries no version number; changes to it are listed at /changelog. Errors are JSON with error, code and hint, except where a response says otherwise. That includes 405 for a method an address does not take and 500 for an unexpected failure.',
    },
    servers: [{ url: baseUrl }],
    security: [{ sessionCookie: [] as string[] }],
    tags: [
      { name: 'Site', description: 'The running site.' },
      { name: 'Lab', description: 'The whole lab’s records. Owners and admins only.' },
      { name: 'Files', description: 'Uploaded files and written documents.' },
      { name: 'Updates', description: 'Research updates.' },
      { name: 'Calendar', description: 'The lab calendar, for calendar apps.' },
    ],
    paths,
    components: {
      securitySchemes: {
        sessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          // Same default as lib/env, which also insists on a database this page does not need.
          name: process.env.SESSION_COOKIE_NAME ?? 'labhinge_session',
          description:
            'Set by logging in with a browser at /login. It lasts 30 days, or until logging out. It is not an API key: it gives full access to the account, so keep it secret.',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          required: ['error', 'code', 'hint'],
          properties: {
            error: { type: 'string', description: 'What went wrong, as a sentence.' },
            code: { type: 'string', enum: Object.values(API_ERRORS).map((e) => e.code), description: 'The kind of error, for a program to act on.' },
            hint: { type: 'string', description: 'What to do next.' },
          },
        },
      },
    },
  };
}
