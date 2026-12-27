/**
 * What changed in Labhinge, newest first, in words a researcher cares about.
 *
 * Add an entry with every release a lab would notice: a date, a headline,
 * and two or three sentences on what they can now do. Not a commit log:
 * fixes nobody saw and test changes stay out.
 */
export type ChangelogEntry = { date: string; title: string; body: string };

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: '2026-12-27',
    title: 'Undo a finished task, and movement that shows what changed',
    body: 'Tick off the wrong task and an Undo button waits for a few seconds to put it back as it was. Tabs, task lists, the calendar and folded sections now move the way you sent them instead of jumping. If your device is set to reduce motion, nothing moves.',
  },
  {
    date: '2026-12-26',
    title: 'Safer uploads, and a fuller privacy statement',
    body: 'A spreadsheet or Word file built to jam the server is now read or refused straight away. The privacy statement now also covers the sign-in details your browser remembers, Vimeo videos, and what is kept after an account is deleted. Nothing new is being collected.',
  },
  {
    date: '2026-12-26',
    title: 'Easier to find your way around, and typos in emails are caught',
    body: 'Every section in the menu has its own icon, setting up a new lab is one clear next step, and pages start higher on the screen. Signing up or inviting someone now refuses an address that cannot exist, so a mistyped email is caught before the invitation goes nowhere.',
  },
  {
    date: '2026-12-25',
    title: 'Long text is kept whole, and a failed save keeps what you typed',
    body: 'A long Word or text protocol used to lose everything after about three pages when it was uploaded, and long notes could lose their end. Both now keep every line. If you uploaded a long protocol before today, add the file again as a new version. When a save is refused or the connection drops, the form keeps your text instead of emptying.',
  },
  {
    date: '2026-12-25',
    title: 'Readable by AI assistants and scripts',
    body: 'The front page and missing pages now answer in Markdown when a program asks for it, every API error says what went wrong and what to do next, and the read-only endpoints are written up on the new API page.',
  },
  {
    date: '2026-12-22',
    title: 'A small spreadsheet inside every experiment',
    body: 'Type measurements straight into a table: one row per sample, one column per variable. Paste cells from Excel, edit it later, and the activity log keeps the old and new values. A table that came from an uploaded file is edited as a copy, so the original never changes. The experiment form no longer asks for results or conclusions, and the lab export now includes every table.',
  },
  {
    date: '2026-12-19',
    title: 'Labhinge 2.0: a calendar you drag on, group chats, and materials from a PDF',
    body: 'Drag across the week view to book time, then click an event to change it. Start a named group chat with just the people you pick. Upload your materials list as a PDF or spreadsheet and the items are added for you. LabBot can listen and answer out loud, and lab owners see each person\'s task progress and hear when work is finished.',
  },
  {
    date: '2026-12-19',
    title: 'Everything links to everything',
    body: 'Every experiment links to its project and its protocol, and each project lists the protocols it used. The guide now explains the difference: a protocol is the method you reuse; an experiment is one run of it, with its own results.',
  },
  {
    date: '2026-12-16',
    title: 'LabBot commands and question history',
    body: 'Type / in LabBot for quick commands: /fill to turn what you did into records, /ask, /photo, /new and /help. Press the up arrow in an empty box to bring back what you asked before.',
  },
  {
    date: '2026-12-16',
    title: 'Export the whole lab record',
    body: 'Owners and admins can download everything as one zip from Settings: spreadsheets of every experiment, note and sample, every protocol version, and the uploaded files. It opens without Labhinge.',
  },
  {
    date: '2026-12-14',
    title: 'Calmer screens, and a cap on runaway AI use',
    body: 'File actions sit behind one Options button, the sidebar lost its decorative dots, and private experiments show a proper lock. Billing names the plan you are actually on. A site-wide daily limit keeps AI costs predictable.',
  },
  {
    date: '2026-12-01',
    title: 'Safer billing pages',
    body: 'The billing page only says you are subscribed when PayPal agrees, whatever is in the address. Card details always go to PayPal and never reach Labhinge.',
  },
  {
    date: '2026-11-24',
    title: 'Private experiments',
    body: 'Limit an experiment to the people working on it. Its notes, files, data and discussion go with it, and nobody else finds it in lists, search, the calendar or LabBot. Owners and admins still see everything.',
  },
  {
    date: '2026-11-24',
    title: 'Bold, italic, lists and indents in every text box',
    body: 'A small formatting bar appears above whichever box you are typing in, with keyboard shortcuts. Notes, methods, tasks and chat all show the formatting.',
  },
  {
    date: '2026-11-24',
    title: 'Plans renew monthly, and stop when unpaid',
    body: 'Each month has to be paid for. If a payment has not arrived three days after it was due, the lab becomes read-only, and nothing is deleted. Paying turns it straight back on.',
  },
  {
    date: '2026-11-24',
    title: 'Preview any file, and see what changed in a protocol',
    body: 'Hover over a file to see what is inside it; click to open it in its own tab. Every protocol version has "See what changed", and a revised Word file becomes the new method.',
  },
  {
    date: '2026-11-24',
    title: 'Faster sign-in and a fuller calendar',
    body: 'The login page remembers your email, and your browser can save your password. LabBot turns meetings and bookings into calendar events, and experiments show on the day they were run.',
  },
  {
    date: '2026-11-22',
    title: 'Notifications that do not flood your inbox',
    body: 'Tasks, direct messages, @mentions and replies arrive in the app, and as one batched email at the pace you choose. Speak into any text box instead of typing.',
  },
  {
    date: '2026-11-21',
    title: 'Data that suggests the next step',
    body: 'Paste a table from a spreadsheet straight into an experiment. Labhinge checks qPCR knockdown, sequencing depth and screen coverage, and says what to look at next.',
  },
  {
    date: '2026-11-20',
    title: 'Less typing',
    body: 'Tell LabBot what you did, or show it a photo of your notebook, and it fills in the experiment, notes, tasks and samples for you to check. Join a lab by pasting the link they sent you.',
  },
  {
    date: '2026-11-17',
    title: 'Chat that keeps decisions with the record',
    body: 'Save a chat message to the experiment it is about. Enter many samples, conditions or invites at once.',
  },
  {
    date: '2026-10-30',
    title: 'Uploads checked by what is inside them',
    body: 'A file is checked by its contents, not its name, and every lab is tested to make sure nothing of it can be reached from another.',
  },
];

/** Entries grouped by month, newest first: [["November 2026", [...]], ...]. */
export function byMonth(entries: ChangelogEntry[] = CHANGELOG): [string, ChangelogEntry[]][] {
  const groups = new Map<string, ChangelogEntry[]>();
  for (const e of [...entries].sort((a, b) => b.date.localeCompare(a.date))) {
    const month = new Date(`${e.date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    groups.set(month, [...(groups.get(month) ?? []), e]);
  }
  return [...groups];
}
