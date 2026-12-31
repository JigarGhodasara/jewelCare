export type Area = 'tasks' | 'repairs' | 'orders' | 'customers' | 'products' | 'reports';
export type Right = 'view' | 'add' | 'edit' | 'delete' | 'assign' | 'verify';
export type StaffRole = 'Admin' | 'Manager' | 'User' | 'Viewer';
export type Role = 'Owner' | StaffRole;
export type EditableRole = Exclude<StaffRole, 'Admin'>;
export type RightsMap = Record<Area, Right[]>;
export const AREAS: Area[] = ['tasks', 'repairs', 'orders', 'customers', 'products', 'reports'];
export const RIGHTS: Right[] = ['view', 'add', 'edit', 'delete', 'assign', 'verify'];
export const EDITABLE_ROLES: EditableRole[] = ['Manager', 'User', 'Viewer'];

/** Modules are switched on for each branch. */
/** After its last day a branch is "ended": it can only be viewed. The dates are sent only to the Owner. */
export interface Branch { id: string; name: string; modules: Area[]; ended: boolean; endsOn?: string | null; daysLeft?: number | null; deleteOn?: string | null; cleared?: boolean }
export interface Company { id: string; name: string; logo?: string | null; branches: Branch[] }
/** True when the open branch has this module, or with "All branches", when any of them has it. */
export const hasModule = (c: Company, branch: string, area: Area) => c.branches.some(b => (branch === 'all' || b.id === branch) && b.modules.includes(area));
export interface Me { user: { id: string; name: string; username: string; role: Role }; mustChange: boolean; /** Logged out after this many minutes without use. */ idle: number; companies: Company[]; rights: RightsMap; scope: 'own' | 'team';
  /** Someone of JewelCare who opened this account. */ openedBy?: string | null; logo?: boolean; news?: { id: string; at: string; title: string; message: string }[] }
export interface StaffItem { id: string; name: string; role: StaffRole; active: boolean; ownRights: boolean; branches: string[]; canEdit: boolean }
/** Active people and the staff limit of each branch. */
export interface StaffPlace { branch: string; used: number; limit: number }
export interface StaffList { people: StaffItem[]; places: StaffPlace[] }
export interface StaffDetail { id: string; name: string; username: string; mobile: string; role: StaffRole; active: boolean; ownRights: boolean; branches: string[]; rights: RightsMap; roleRights: RightsMap | null }
export type RoleRights = Record<EditableRole, { scope: 'own' | 'team'; rights: RightsMap }>;

export interface Person { id: string; name: string }
/** A customer of the Customer Master. Old walk-ins may have only a name or only a mobile. */
export interface Chosen { id: string; name: string | null; mobile: string | null }
export type Result = 'open' | 'bought' | 'not';
export type Reason = 'price' | 'design' | 'size' | 'stock' | 'looking' | 'back' | 'other';
export type Item = 'ring' | 'necklace' | 'earrings' | 'bangles' | 'chain' | 'mangalsutra' | 'pendant' | 'other';
/** A product of the company's own list, as it is shown in an inquiry or an order. */
export interface Shown { id: string; name: string; category: string; purity: string; photo?: string | null }
export interface Visit {
  id: string; branch: string; who: Person; helper: Person | null; startedAt: string; closedAt: string | null; result: Result; reason: Reason | null; reasonNote: string | null; tagNo: string | null; billNo: string | null; amount: number | null;
  /** Only inquiries from before the product list have items. */ items: Item[]; products: Shown[]; customer: Chosen | null; name: string | null; mobile: string | null; call: { id: string; on: string; /** came: bought in the showroom before anybody called. */ outcome: 'bought' | 'not_interested' | 'came' | null } | null; canEdit: boolean; canRemove: boolean;
}
export interface Call { id: string; on: string; visit: string; visitedAt: string; name: string | null; mobile: string | null; note: string | null; who: Person; items: Item[]; products: Shown[]; canDo: boolean }
export type Priority = 'normal' | 'high' | 'urgent';
export type Repeats = 'never' | 'daily' | 'weekly' | 'monthly';
export interface Task {
  id: string; kind: 'work' | 'call'; visit: string | null; branch: string; title: string; description: string | null; who: Person; by: Person; dueAt: string; priority: Priority; photoNeeded: boolean; checkNeeded: boolean; repeats: Repeats; stillRepeats: boolean;
  status: 'assigned' | 'started' | 'submitted' | 'done' | 'not_done'; note: string | null; reason: string | null; outcome: string | null; submittedAt: string | null; doneAt: string | null;
  can: Record<'start' | 'complete' | 'notDone' | 'voice' | 'check' | 'edit' | 'remove', boolean>; /** In the list: it has a voice update. */ voice?: boolean;
}
export interface Voice { id: string; who: string | null; at: string; seconds: number; canDelete: boolean }
export type Work = 'polish' | 'resize' | 'tighten' | 'join' | 'clean' | 'other';
export type RepairStage = 'give' | 'karigar' | 'deliver' | 'delivered' | 'cancelled';
export interface Repair {
  id: string; number: string; /** The number of the whole repair, which can have several products. */ repairNo: string; line: number; /** Empty in repairs from before the product list. */ product: string | null; purityNote: string | null; branch: string; customer: Chosen; name: string; mobile: string; item: Item; itemNote: string | null; work: Work[]; workNote: string | null; weight: number; weightGiven: number | null; weightBack: number | null; /** What it will cost, said when the item is received. */ estimate: number | null; promisedOn: string; stage: RepairStage; who: Person;
  karigar: { id: string; name: string; mobile: string | null } | null; karigarDue: string | null; amount: number | null; reason: string | null; createdAt: string; closedAt: string | null; late: boolean;
  can: Record<'give' | 'back' | 'deliver' | 'edit' | 'cancel' | 'move', boolean>;
}
export interface RepairStep { id: string; at: string; step: 'received' | 'given' | 'back' | 'passed' | 'failed' | 'informed' | 'no_answer' | 'later' | 'message' | 'changed' | 'delivered' | 'cancelled'; who: string; karigar: string | null; weight: number | null; dueOn: string | null; note: string | null; photos: string[] }
export type Purity = '22K' | '18K' | '14K' | 'silver' | 'other';
export type OrderStage = 'send' | 'maker' | 'deliver' | 'delivered' | 'cancelled';
export type MakerKind = 'karigar' | 'supplier';
export interface Order {
  id: string; number: string; /** The number of the whole order, which can have several products. */ orderNo: string; line: number; /** Empty in orders from before the product list. */ product: string | null; branch: string; customer: Chosen; name: string; mobile: string; item: Item; itemNote: string | null; purity: Purity; purityNote: string | null; size: string | null; details: string | null; weight: number; weightMade: number | null; deliverOn: string; advance: number | null; stage: OrderStage; who: Person;
  maker: { id: string; kind: MakerKind; name: string; mobile: string | null } | null; makerDue: string | null; billNo: string | null; markSent: string | null; huid: string | null; callOn: string | null; reason: string | null; createdAt: string; closedAt: string | null; late: boolean;
  can: Record<'send' | 'receive' | 'deliver' | 'edit' | 'cancel' | 'move', boolean>;
}
export interface OrderStep { id: string; at: string; step: 'taken' | 'sent' | 'received' | 'matched' | 'returned' | 'purchased' | 'marking' | 'marked' | 'unmarked' | 'informed' | 'no_answer' | 'later' | 'shared' | 'message' | 'changed' | 'delivered' | 'cancelled'; who: string; maker: string | null; weight: number | null; dueOn: string | null; note: string | null; photos: string[] }
/** repairs, orders and items count what is with them now. One who was used once cannot be deleted. */
export interface Maker { id: string; kind: MakerKind; name: string; mobile: string | null; active: boolean; items: number; repairs: number; orders: number; used: boolean }

/** The code is a key in words.ts, so every error has a clear message. */
export class ApiError extends Error {
  code: string; status: number; /** What else the server said, such as who already has this mobile number. */ data: unknown;
  constructor(code: string, status: number, data?: unknown) { super(code); this.code = code; this.status = status; this.data = data; }
}
/** A branch where all logins are in use. lost: this person had a login there, and it was taken after a long pause. */
export interface Full { branch: string; limit: number; people: string[]; lost: boolean }
let onFull = (_: Full) => {};
export const whenFull = (fn: (f: Full) => void) => { onFull = fn; };
/** Opening a branch takes one of its logins. */
export const enter = (branch: string) => api('POST', '/enter', { branch });
let onSignedOut = (_: string) => {};
export const whenSignedOut = (fn: (code: string) => void) => { onSignedOut = fn; };

/** Super Admin at /admin is a separate side with its own login. */
export const ADMIN = /^\/admin\/?$/.test(location.pathname);
export const BASE = ADMIN ? '/api/v1/platform' : '/api/v1/tenant';

/** Sends one picture and returns its ID. It is kept only when the form it belongs to is saved. */
export const upload = async (picture: Blob) => (await api<{ id: string }>('POST', '/photos', picture)).id;
export async function api<T = unknown>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, headers: { 'x-jewel': '1', ...(body !== undefined && { 'content-type': body instanceof Blob ? body.type : 'application/json' }) }, body: body === undefined || body instanceof Blob ? body : JSON.stringify(body) });
  } catch { throw new ApiError('offline', 0); }
  const data = await res.json().catch(() => ({ error: 'server' }));
  if (!res.ok) {
    if (data.error === 'login' || data.error === 'idle' || data.error === 'owner_out' || data.error === 'change_password') onSignedOut(data.error);
    if (data.error === 'logins_full') onFull({ branch: data.branch, limit: data.limit, people: data.people, lost: path !== '/login' && path !== '/enter' });
    throw new ApiError(data.error ?? 'server', res.status, data);
  }
  return data as T;
}
