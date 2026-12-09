/**
 * Tilda's site tools. They never run anything on the server: each one becomes an
 * "action" event the browser carries out (navigate, point, show a button), after
 * the browser checks it again against its own whitelist (guide-map.js).
 * Here they are validated against the same generated lists, so the model can only
 * name pages, sections and technologies that exist on the site.
 */
import { PAGE_KEYS, ANCHORS, TECHNOLOGIES, PAGE_TITLES } from '../generated/knowledge';

export const MOODS = ['happy', 'proud', 'sorry', 'surprised', 'wink', 'love'] as const;

export const TOOLS = [
  {
    name: 'show_on_site',
    description: 'Open a page of the portfolio site and point at one section on it. page is a page key from the knowledge. anchor must be one of the [anchor: …] ids listed under that same page, or "" to open the page without pointing at a section.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        page: { type: 'string', enum: [...PAGE_KEYS], description: 'Page key, for example "project-sferecli".' },
        anchor: { type: 'string', description: 'An anchor id listed under that page, for example "key:pd.role", or "".' },
      },
      required: ['page', 'anchor'],
      additionalProperties: false,
    },
  },
  {
    name: 'show_projects_using',
    description: 'Open the Projects page filtered to the projects that use one technology.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: { technology: { type: 'string', enum: [...TECHNOLOGIES] } },
      required: ['technology'],
      additionalProperties: false,
    },
  },
  {
    name: 'offer_whatsapp',
    description: "Show a button that opens a WhatsApp chat with Anas with a message already typed. For hiring, project ideas, software work, prices, availability, or anything you cannot answer.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: { message: { type: 'string', description: "What the visitor will send, in their voice and language, first person, one or two sentences summing up what they need, under 280 characters, no greeting. E.g. \"I need a Python script that tracks Amazon prices every day and alerts me when they drop.\"" } },
      required: ['message'],
      additionalProperties: false,
    },
  },
  {
    name: 'offer_cv',
    description: "Show the button that downloads Anas's CV in the page language.",
    strict: true,
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
  {
    name: 'suggest_replies',
    description: "Offer two or three short follow-up questions the visitor can tap, each under five words, in the visitor's language.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: { replies: { type: 'array', items: { type: 'string' } } },
      required: ['replies'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_mood',
    description: "Change Tilda's facial expression for this reply.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: { mood: { type: 'string', enum: [...MOODS] } },
      required: ['mood'],
      additionalProperties: false,
    },
  },
];

export type Action = Record<string, unknown> & { type: string };
export interface ToolOutcome { action?: Action; message: string; error?: boolean }

const clean = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);

/** Validate one tool call. Errors go back to the model so it can correct itself. */
export function runTool(name: string, input: Record<string, unknown>): ToolOutcome {
  switch (name) {
    case 'show_on_site': {
      const page = String(input.page ?? '');
      const anchor = String(input.anchor ?? '');
      if (!(PAGE_KEYS as readonly string[]).includes(page)) return { error: true, message: 'Unknown page. Use a page key from the knowledge.' };
      if (anchor && !ANCHORS[page].includes(anchor)) {
        return { error: true, message: 'That anchor is not on ' + page + '. Valid anchors there: ' + (ANCHORS[page].join(', ') || 'none') + '. Use one of them or "".' };
      }
      return { action: { type: 'show', page, anchor }, message: 'Shown: ' + PAGE_TITLES[page] + (anchor ? ' at ' + anchor : '') + '. The visitor is looking at it now. Continue your answer in words from where you stopped: one to three short sentences (the whole answer stays around 50 words), without repeating your first sentence.' };
    }
    case 'show_projects_using': {
      const technology = String(input.technology ?? '');
      if (!(TECHNOLOGIES as readonly string[]).includes(technology)) return { error: true, message: 'Unknown technology.' };
      return { action: { type: 'filter', technology }, message: 'Projects page filtered to ' + technology + '. The visitor is looking at it now. Continue your answer in words from where you stopped: one to three short sentences (the whole answer stays around 50 words), without repeating your first sentence.' };
    }
    case 'offer_whatsapp':
      // The browser adds the greeting; drop one the model may have written anyway.
      return { action: { type: 'whatsapp', message: clean(input.message, 320).replace(/^(hi|hello|hey|dear|مرحبا|مرحباً|هلا|السلام عليكم|أهلا|اهلا)[^,،.!\n]{0,20}[,،.!]\s*/i, '') }, message: 'WhatsApp button shown with the message ready.' };
    case 'offer_cv':
      return { action: { type: 'cv' }, message: 'CV button shown.' };
    case 'suggest_replies': {
      const replies = (Array.isArray(input.replies) ? input.replies : []).map(r => clean(r, 48)).filter(Boolean).slice(0, 3);
      return { action: { type: 'replies', replies }, message: 'Suggestions shown.' };
    }
    case 'set_mood': {
      const mood = String(input.mood ?? '');
      if (!(MOODS as readonly string[]).includes(mood)) return { error: true, message: 'Unknown mood.' };
      return { action: { type: 'mood', mood }, message: 'Mood set.' };
    }
    default:
      return { error: true, message: 'Unknown tool.' };
  }
}
