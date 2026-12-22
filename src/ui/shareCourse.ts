// Sends a course to someone as a file: through the phone's share sheet (Messages, WhatsApp, Mail,
// AirDrop ...) where the browser allows it, otherwise as a download. The other person adds it with
// Import. Only the course travels, never your progress.

import { downloadJson } from '../core/download.ts';
import { storage } from '../core/storage.ts';
import { courseLink } from '../core/courseLink.ts';
import { shareText, type ShareTextResult } from './shareText.ts';
import type { Course } from '../core/types.ts';

export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

export async function shareCourse(course: Course, text: string): Promise<ShareResult> {
  const name = `${course.id}.json`;
  const clips = await storage.exportClips(course.id).catch(() => null);
  const whole = clips ? { ...course, clips } : course;
  const file = new File([JSON.stringify(whole, null, clips ? undefined : 2)], name, { type: 'application/json' });
  try {
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: course.title, text });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
  }
  downloadJson(name, whole);
  return 'downloaded';
}

/**
 * Sends a course as a link that adds it in one tap. Phones get the share sheet, computers a copied
 * link. A course too big for a link gets 'tooBig', and the caller offers the file instead.
 */
export async function shareCourseLink(course: Course, text: string): Promise<ShareTextResult | 'tooBig'> {
  const link = await courseLink(course, location.href);
  if (!link) return 'tooBig';
  return shareText(`${text}\n${link}`);
}
