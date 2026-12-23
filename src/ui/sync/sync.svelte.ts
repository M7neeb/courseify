// Keeps the PC and the phone in step through the learner's Google Drive. A sync downloads the Drive
// copy, merges it with this device's data (core/syncMerge.ts), saves the result here and uploads it.
// It runs when the app opens, when it goes to the background after a change, and on "Sync now".

import { syncPhotos } from './photos.ts';
import { stopReminders } from '../reminders/reminders.svelte.ts';
import { storage } from '../../core/storage.ts';
import { canonical, mergeSyncData, parseSyncFile, sameData, SYNC_FORMAT_VERSION, SYNCED_EVENT, type SyncData, type SyncFile } from '../../core/syncMerge.ts';
import { USERDATA_SCHEMA_VERSION } from '../../core/types.ts';
import { schoolSettled } from '../../core/schoolStore.svelte.ts';
import { reloadAll, showToast } from '../../core/state.svelte.ts';
import { forgetNotes, isShared, leaveShared } from '../../core/shared.ts';
import { t } from '../../i18n/i18n.ts';
import { dropToken, getAccessToken, loadAccount, saveAccount, signIn, signOut, SignInNeededError, takeRedirectOutcome, type SyncAccount } from './auth.ts';
import { syncConfigured } from './config.ts';
import { accountEmail, AuthError, download, fileVersion, findFile, upload } from './drive.ts';

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'offline' | 'error' | 'needsSignIn' | 'newerApp';

export const sync = $state({
  configured: syncConfigured(),
  account: loadAccount() as SyncAccount,
  status: 'idle' as SyncStatus,
  /** Someone else's computer: nothing is kept here (core/shared.ts). */
  shared: isShared()
});

const DEVICE_KEY = 'course-app:deviceId';

let running: Promise<void> | null = null;
let writesAtLastSync = -1;

function setAccount(patch: Partial<SyncAccount>): void {
  sync.account = { ...sync.account, ...patch };
  saveAccount($state.snapshot(sync.account) as SyncAccount);
}

function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'unknown';
  }
}

/** Called once when the app has loaded its data: finishes a sign-in and syncs. */
export async function startSync(): Promise<void> {
  if (!sync.configured) return;
  const outcome = await takeRedirectOutcome();
  sync.account = loadAccount();
  if (outcome === 'connected') showToast(t(sync.shared ? 'shared.connected' : 'sync.connected'));
  if (outcome === 'refused') showToast(t('sync.refused'));
  if (outcome === 'failed') showToast(t('sync.connectFailed'));
  if (sync.shared) watchShared();
  if (!sync.account.connected) return;
  if (sync.account.needsSignIn) sync.status = 'needsSignIn';
  void syncNow({ reason: 'open' });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void syncNow({ reason: 'hide' });
    else void syncNow({ reason: 'show' });
  });
  window.addEventListener('online', () => void syncNow({ reason: 'show' }));
}

/** Connects this device: off to Google, back with a token, then the first sync. */
export function connect(shared = false): void {
  void signIn(shared || isShared());
}

export async function disconnect(): Promise<void> {
  await signOut();
  sync.account = loadAccount();
  sync.status = 'idle';
}

// ---------- a shared computer ----------

/** Changes go up this soon, because nothing here can keep them. */
const SAVE_MS = 15_000;
/** Walked off without finishing: after this long without a touch the tab empties itself. */
const IDLE_MS = 20 * 60_000;
/** ... and this long at most when the last changes could not be saved. */
const IDLE_LIMIT_MS = 40 * 60_000;

const unsaved = (): boolean => storage.writeCount() !== writesAtLastSync;
let leaving = false;

function watchShared(): void {
  let touched = Date.now();
  for (const event of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const) window.addEventListener(event, () => (touched = Date.now()), { passive: true });
  window.addEventListener('beforeunload', (event) => {
    if (!leaving && unsaved()) event.preventDefault();
  });
  setInterval(() => {
    if (leaving) return;
    // A film runs without anyone touching the computer.
    if ([...document.querySelectorAll('video, audio')].some((m) => !(m as HTMLMediaElement).paused)) touched = Date.now();
    const idle = Date.now() - touched;
    if (idle > IDLE_MS && (!unsaved() || idle > IDLE_LIMIT_MS)) leave();
    else if (unsaved() && !sync.account.needsSignIn) void syncNow({ reason: 'hide' });
  }, SAVE_MS);
}

function leave(): void {
  leaving = true;
  leaveShared();
}

/** Saves to Drive and empties the tab. False when saving failed and the learner chose to stay. */
export async function finishShared(): Promise<boolean> {
  // One that was already running may have missed the last change.
  for (let i = 0; i < 2 && unsaved(); i++) await syncNow({ reason: 'hide' });
  if (unsaved() && !confirm(t('shared.unsavedConfirm'))) return false;
  leave();
  return true;
}

/** Deletes everything Courseify keeps in this browser and signs it out. The copy in Drive stays. */
export async function eraseDevice(): Promise<void> {
  const connected = sync.account.connected;
  if (!confirm(t(connected ? 'erase.confirm' : 'erase.confirmOnly'))) return;
  if (connected) {
    for (let i = 0; i < 2 && unsaved(); i++) await syncNow({ reason: 'hide' });
    if (unsaved() && !confirm(t('erase.unsavedConfirm'))) return;
  }
  await signOut();
  await stopReminders();
  // Leaving the page must not start one more sync.
  sync.account = { connected: false };
  await storage.eraseAll();
  forgetNotes();
  history.replaceState(null, '', `${location.pathname}#/home`);
  location.reload();
}

type Reason = 'open' | 'show' | 'hide' | 'manual';

/** Runs one sync (or joins the one already running; `force` always looks at Drive afresh). */
export function syncNow({ reason, force = false }: { reason: Reason; force?: boolean }): Promise<void> {
  if (!sync.configured || !sync.account.connected) return Promise.resolve();
  if (force && running) return running.then(() => syncNow({ reason, force }));
  // Going to the background with nothing new to send: nothing to do.
  if (!force && reason === 'hide' && storage.writeCount() === writesAtLastSync) return Promise.resolve();
  // Coming back to the app shortly after a sync: the other device has hardly had a chance to change things.
  if (reason === 'show' && recentlySynced(5 * 60 * 1000)) return Promise.resolve();
  running ??= run(reason).finally(() => {
    running = null;
  });
  return running;
}

function recentlySynced(ms: number): boolean {
  const last = sync.account.lastSyncAt ? Date.parse(sync.account.lastSyncAt) : 0;
  return Date.now() - last < ms;
}

async function run(reason: Reason): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    sync.status = 'offline';
    if (reason === 'manual') showToast(t('sync.offline'));
    return;
  }
  if (sync.account.needsSignIn) {
    askToSignIn(reason);
    return;
  }
  sync.status = 'syncing';
  try {
    await schoolSettled();
    let token = await getAccessToken();
    if (!token) {
      askToSignIn(reason);
      return;
    }
    let pulled: boolean;
    try {
      pulled = await exchange(token);
    } catch (e) {
      if (!(e instanceof AuthError)) throw e;
      // Google turned the access token down early: get a fresh one and try once more.
      dropToken();
      token = await getAccessToken();
      if (!token) throw new SignInNeededError('signin');
      pulled = await exchange(token);
    }
    if (!sync.account.email) {
      const email = await accountEmail(token);
      if (email) setAccount({ email });
    }
    // The notes are safe by now: photos that fail go up with the next sync.
    const photosAt = storage.writeCount();
    const sent = await syncPhotos(token).then(() => true, () => false);
    if (!sent && isShared()) writesAtLastSync = Math.min(writesAtLastSync, photosAt - 1);
    setAccount({ lastSyncAt: new Date().toISOString(), needsSignIn: false });
    sync.status = 'ok';
    if (pulled && reason !== 'hide') showToast(t('sync.pulled'));
    else if (reason === 'manual') showToast(t('sync.done'));
  } catch (e) {
    if (e instanceof SignInNeededError || e instanceof AuthError) {
      sync.account = loadAccount();
      setAccount({ needsSignIn: true });
      askToSignIn(reason);
      return;
    }
    if (e instanceof NewerAppError) {
      sync.status = 'newerApp';
      if (reason !== 'hide') showToast(t('sync.newerApp'));
      return;
    }
    sync.status = 'error';
    if (reason === 'manual' || reason === 'open') showToast(t('sync.failed'));
  }
}

/** The saved sign-in is gone: tapping Sync now goes to Google, anything else just says so. */
function askToSignIn(reason: Reason): void {
  sync.status = 'needsSignIn';
  if (reason === 'manual') void signIn();
  else if (reason === 'open') showToast(t('sync.needsSignIn'));
}

class NewerAppError extends Error {}

/** Download, merge, save, upload. Starts over (twice at most) if something changed in between. */
async function exchange(token: string): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const writesBefore = storage.writeCount();
    const local = canonical(await storage.exportSyncData());
    const remoteFile = await findFile(token);
    let remote: SyncData | null = null;
    if (remoteFile) {
      const parsed = parseSyncFile(await download(token, remoteFile.id));
      if (!parsed.ok && parsed.reason === 'newer') throw new NewerAppError('newer');
      // An unreadable file is replaced by this device's data, which is complete on its own.
      if (parsed.ok) remote = parsed.file.data;
    }
    const merged = remote ? mergeSyncData(local, remote) : local;
    const localChanged = !sameData(merged, local);
    const remoteChanged = !remote || !sameData(merged, remote);

    // The saves the merged data includes. Anything saved after this point still has to go up.
    let included = writesBefore;
    if (localChanged) {
      // The learner saved something while this merge ran: merge again so it is not lost.
      if (storage.writeCount() !== writesBefore) continue;
      await storage.applySyncData(merged);
      included = storage.writeCount();
      await reloadAll();
      window.dispatchEvent(new CustomEvent(SYNCED_EVENT));
    }
    if (remoteChanged) {
      // The other device uploaded meanwhile: merge again with its copy.
      if (remoteFile && (await fileVersion(token, remoteFile.id)) !== remoteFile.version) continue;
      const file: SyncFile = {
        kind: 'courseify-sync',
        formatVersion: SYNC_FORMAT_VERSION,
        userDataVersion: USERDATA_SCHEMA_VERSION,
        updatedAt: new Date().toISOString(),
        deviceId: deviceId(),
        data: merged
      };
      await upload(token, JSON.stringify(file), remoteFile);
    }
    writesAtLastSync = included;
    return localChanged;
  }
  throw new Error('busy');
}
