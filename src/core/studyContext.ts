// The one place a study screen's block context is built. Every screen that shows questions (a
// lesson, a practice set, a review session, a course challenge) hands the same reads and writes to
// the blocks, so answers, mastery, cards and activity are always recorded the same way.

import {
  app,
  courseSettings,
  displayTitle,
  getCourse,
  unitMasteryFor,
  recordActivity,
  recordMasteryAttempt,
  saveQuestionEdit,
  updateProgress,
  updateSettings
} from './state.svelte.ts';
import type { Snippet } from 'svelte';
import { answerInTest, skillIndex, skillPoints, skillTitle } from './mastery.ts';
import { editValues, findQuestion, isEditable } from './editQuestion.ts';
import type { BlockContext } from './types.ts';

export interface StudyItem {
  /** The flat item id: a lesson id, "<moduleId>:test", "final-exam", or a screen's own id. */
  lessonId: string;
  itemKind: 'lesson' | 'test' | 'exam';
  moduleId: string | null;
}

export interface StudyOptions {
  /** Host action for "Continue" at the end of a quiz set. */
  onSetContinue?: () => void;
  /** Count every answer as a test answer (true: a course challenge) or never (false: a practice set).
   *  Left out, answers in a unit test or the final exam count as test answers. */
  inTest?: boolean;
  /** Allow pasted video and image overrides (only the lesson player shows media). */
  media?: boolean;
  /** A practice set: questions start unanswered instead of showing the saved answers. */
  freshRun?: boolean;
  /** A timed mock exam: when it ends (ms since 1970). No hints, no feedback until the end. */
  examDeadline?: number;
  /** Called once when the mock exam is handed in. */
  onExamDone?: (right: number, total: number, rightIds: readonly string[]) => void;
  /** Shown under the grade of the mock exam. */
  underGrade?: Snippet;
}

export function studyContext(courseId: string, item: StudyItem, options: StudyOptions = {}): BlockContext {
  const course = getCourse(courseId);
  const questionSkills = course ? skillIndex(course) : new Map<string, string>();
  const media = options.media === true;
  // The course's own settings win over the app-wide ones.
  const settings = courseSettings(courseId);
  return {
    courseId,
    lessonId: item.lessonId,
    itemKind: item.itemKind,
    moduleId: item.moduleId,
    explanationLevel: settings.explanationLevel,
    explanationLanguage: settings.explanationLanguage,
    questionLanguage: settings.questionLanguage,
    autoplayVideo: settings.autoplayVideo,
    askConfidence: options.examDeadline ? false : settings.askConfidence,
    recallFirst: options.examDeadline ? false : settings.recallFirst,
    allowHints: options.examDeadline ? false : settings.allowHints,
    acceptTypos: settings.acceptTypos,
    showWarmups: settings.showWarmups,
    askWhy: options.examDeadline ? false : settings.askWhy,
    sounds: settings.sounds,
    celebrations: settings.celebrations,
    courseTitle: course ? displayTitle(course) : courseId,
    getAnswer: (qid) => app.progress[courseId]?.answers[qid],
    recordAnswer: (qid, record) => {
      const wasCorrect = app.progress[courseId]?.answers[qid]?.correct === true;
      void updateProgress(courseId, (p) => {
        p.answers[qid] = record;
      });
      if (record.correct && !wasCorrect) void recordActivity('correct');
    },
    getVideoOverride: (bid) => (media ? app.progress[courseId]?.videoOverrides[bid] : undefined),
    setVideoOverride: (bid, url) => {
      if (!media) return;
      void updateProgress(courseId, (p) => {
        p.videoOverrides[bid] = url;
      });
    },
    videoRate: settings.videoRate ?? 1,
    videoCaptions: settings.videoCaptions === true,
    setVideoPrefs: (patch) => void updateSettings(patch),
    getVideoSpot: (bid) => app.progress[courseId]?.videos?.[bid],
    saveVideoSpot: (bid, time, watched) => {
      if (!Number.isFinite(time) || time < 0) return;
      void updateProgress(courseId, (p) => {
        p.videos ??= {};
        const before = p.videos[bid];
        p.videos[bid] = { time: Math.round(time * 10) / 10, at: new Date().toISOString(), ...(watched || before?.watched ? { watched: true } : {}) };
      });
    },
    getImageOverride: (bid) => (media ? app.progress[courseId]?.imageOverrides?.[bid] : undefined),
    setImageOverride: (bid, url, credit) => {
      if (!media) return;
      void updateProgress(courseId, (p) => {
        p.imageOverrides ??= {};
        p.imageOverrides[bid] = url;
        // A pasted link has no credit; any credit of the picture it replaces goes with it.
        if (credit) (p.imageCredits ??= {})[bid] = credit;
        else if (p.imageCredits) delete p.imageCredits[bid];
      });
    },
    getImageCredit: (bid) => (media ? app.progress[courseId]?.imageCredits?.[bid] : undefined),
    reportQuestion: (qid, report) => {
      void updateProgress(courseId, (p) => {
        p.reports ??= {};
        if (report) p.reports[qid] = report;
        else delete p.reports[qid];
      });
    },
    isReported: (qid) => app.progress[courseId]?.reports?.[qid] !== undefined,
    editableQuestion: (qid) => {
      const q = course ? findQuestion(course, qid) : undefined;
      return q && isEditable(q) ? editValues(q, settings.questionLanguage) : null;
    },
    editQuestion: (qid, edit) => {
      return saveQuestionEdit(courseId, qid, settings.questionLanguage, edit);
    },
    skillIdFor: (qid) => questionSkills.get(qid) ?? item.lessonId,
    skillTitleFor: (sid) => (course ? skillTitle(course, sid) : sid),
    getSkillMastery: (sid) => app.mastery[courseId]?.skills[sid],
    getSkillPoints: (sid) => skillPoints(app.mastery[courseId], sid),
    recordMasteryAttempt: (attempt) => recordMasteryAttempt(courseId, { ...attempt, inTest: answerInTest(item.itemKind, options.inTest) }),
    getModuleMasteryPercent: (mid) => unitMasteryFor(courseId, mid),
    onSetContinue: options.onSetContinue,
    freshRun: options.freshRun === true,
    onExamDone: options.onExamDone,
    underGrade: options.underGrade,
    ...(options.examDeadline ? { examDeadline: options.examDeadline } : {})
  };
}
