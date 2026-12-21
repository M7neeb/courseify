// The Big Five questionnaire: Goldberg's 50 Big-Five factor markers from the International
// Personality Item Pool (ipip.ori.org), which is in the public domain. Ten statements per trait, in
// turn. The German wording is this app's own translation.

export type Trait = 'extraversion' | 'agreeableness' | 'conscientiousness' | 'stability' | 'openness';
export const TRAITS: Trait[] = ['extraversion', 'agreeableness', 'conscientiousness', 'stability', 'openness'];

export interface Statement {
  trait: Trait;
  /** -1: agreeing speaks against the trait. */
  key: 1 | -1;
  en: string;
  de: string;
}

const SETS: Record<Trait, [1 | -1, string, string][]> = {
  extraversion: [
    [1, 'I am the life of the party.', 'Ich bringe auf Partys Stimmung in die Runde.'],
    [-1, "I don't talk a lot.", 'Ich rede nicht viel.'],
    [1, 'I feel comfortable around people.', 'Ich fühle mich unter Menschen wohl.'],
    [-1, 'I keep in the background.', 'Ich halte mich im Hintergrund.'],
    [1, 'I start conversations.', 'Ich fange Gespräche an.'],
    [-1, 'I have little to say.', 'Ich habe wenig zu sagen.'],
    [1, 'I talk to a lot of different people at parties.', 'Auf Partys rede ich mit vielen verschiedenen Leuten.'],
    [-1, "I don't like to draw attention to myself.", 'Ich mag es nicht, Aufmerksamkeit auf mich zu ziehen.'],
    [1, "I don't mind being the center of attention.", 'Es macht mir nichts aus, im Mittelpunkt zu stehen.'],
    [-1, 'I am quiet around strangers.', 'Unter Fremden bin ich still.']
  ],
  agreeableness: [
    [-1, 'I feel little concern for others.', 'Andere Menschen kümmern mich wenig.'],
    [1, 'I am interested in people.', 'Ich interessiere mich für Menschen.'],
    [-1, 'I insult people.', 'Ich beleidige andere.'],
    [1, "I sympathize with others' feelings.", 'Ich kann mitfühlen, wie es anderen geht.'],
    [-1, "I am not interested in other people's problems.", 'Die Probleme anderer interessieren mich nicht.'],
    [1, 'I have a soft heart.', 'Ich habe ein weiches Herz.'],
    [-1, 'I am not really interested in others.', 'Andere interessieren mich eigentlich nicht.'],
    [1, 'I take time out for others.', 'Ich nehme mir Zeit für andere.'],
    [1, "I feel others' emotions.", 'Ich spüre, was andere fühlen.'],
    [1, 'I make people feel at ease.', 'In meiner Gegenwart fühlen sich andere wohl.']
  ],
  conscientiousness: [
    [1, 'I am always prepared.', 'Ich bin immer vorbereitet.'],
    [-1, 'I leave my belongings around.', 'Ich lasse meine Sachen herumliegen.'],
    [1, 'I pay attention to details.', 'Ich achte auf Einzelheiten.'],
    [-1, 'I make a mess of things.', 'Ich bringe Dinge durcheinander.'],
    [1, 'I get chores done right away.', 'Ich erledige lästige Aufgaben sofort.'],
    [-1, 'I often forget to put things back in their proper place.', 'Ich vergesse oft, Dinge an ihren Platz zurückzulegen.'],
    [1, 'I like order.', 'Ich mag Ordnung.'],
    [-1, 'I shirk my duties.', 'Ich drücke mich vor meinen Pflichten.'],
    [1, 'I follow a schedule.', 'Ich halte mich an einen Zeitplan.'],
    [1, 'I am exacting in my work.', 'Bei meiner Arbeit nehme ich es genau.']
  ],
  stability: [
    [-1, 'I get stressed out easily.', 'Ich gerate leicht in Stress.'],
    [1, 'I am relaxed most of the time.', 'Ich bin die meiste Zeit entspannt.'],
    [-1, 'I worry about things.', 'Ich mache mir Sorgen.'],
    [1, 'I seldom feel blue.', 'Ich bin selten niedergeschlagen.'],
    [-1, 'I am easily disturbed.', 'Ich lasse mich leicht aus der Ruhe bringen.'],
    [-1, 'I get upset easily.', 'Ich rege mich leicht auf.'],
    [-1, 'I change my mood a lot.', 'Meine Stimmung wechselt oft.'],
    [-1, 'I have frequent mood swings.', 'Ich habe häufig Stimmungsschwankungen.'],
    [-1, 'I get irritated easily.', 'Ich bin schnell gereizt.'],
    [-1, 'I often feel blue.', 'Ich bin oft niedergeschlagen.']
  ],
  openness: [
    [1, 'I have a rich vocabulary.', 'Ich habe einen großen Wortschatz.'],
    [-1, 'I have difficulty understanding abstract ideas.', 'Abstrakte Ideen zu verstehen fällt mir schwer.'],
    [1, 'I have a vivid imagination.', 'Ich habe eine lebhafte Fantasie.'],
    [-1, 'I am not interested in abstract ideas.', 'Abstrakte Ideen interessieren mich nicht.'],
    [1, 'I have excellent ideas.', 'Ich habe ausgezeichnete Ideen.'],
    [-1, 'I do not have a good imagination.', 'Ich habe keine gute Vorstellungskraft.'],
    [1, 'I am quick to understand things.', 'Ich verstehe Dinge schnell.'],
    [1, 'I use difficult words.', 'Ich benutze schwierige Wörter.'],
    [1, 'I spend time reflecting on things.', 'Ich nehme mir Zeit, über Dinge nachzudenken.'],
    [1, 'I am full of ideas.', 'Ich stecke voller Ideen.']
  ]
};

/** The 50 statements in the order they are asked: one per trait in turn. Answers are saved by position, so the order stays. */
export const STATEMENTS: Statement[] = Array.from({ length: 50 }, (_, i) => {
  const trait = TRAITS[i % 5];
  const [key, en, de] = SETS[trait][Math.floor(i / 5)];
  return { trait, key, en, de };
});

export const PER_PAGE = 10;

export interface PersonalityRun {
  id: string;
  startedAt: string;
  finishedAt?: string;
  /** 1 (not at all like me) to 5 (very much like me), by position in STATEMENTS. */
  answers: (number | null)[];
}

export function startPersonality(now: Date, rng: () => number): PersonalityRun {
  return { id: `p-${now.getTime().toString(36)}-${Math.floor(rng() * 1e9).toString(36)}`, startedAt: now.toISOString(), answers: STATEMENTS.map(() => null) };
}

export function rate(run: PersonalityRun, index: number, value: number): PersonalityRun {
  if (run.finishedAt || index < 0 || index >= STATEMENTS.length || !(value >= 1 && value <= 5)) return run;
  return { ...run, answers: run.answers.map((a, i) => (i === index ? value : a)) };
}

/** The first page with a statement still open. */
export function openPage(run: PersonalityRun): number {
  const i = run.answers.findIndex((a) => a === null);
  return i < 0 ? STATEMENTS.length / PER_PAGE - 1 : Math.floor(i / PER_PAGE);
}

export function finishPersonality(run: PersonalityRun, now: Date): PersonalityRun {
  return run.finishedAt || run.answers.some((a) => a === null) ? run : { ...run, finishedAt: now.toISOString() };
}

export interface TraitScore {
  trait: Trait;
  /** Average of the ten answers after turning the reversed statements round, 1 to 5. */
  mean: number;
  level: 'low' | 'middle' | 'high';
}

export function traitScores(run: PersonalityRun): TraitScore[] {
  return TRAITS.map((trait) => {
    const values = STATEMENTS.flatMap((s, i) => {
      const a = run.answers[i];
      return s.trait !== trait || a === null || a === undefined ? [] : [s.key === 1 ? a : 6 - a];
    });
    const mean = values.length ? Math.round((10 * values.reduce((x, y) => x + y, 0)) / values.length) / 10 : 3;
    return { trait, mean, level: mean >= 3.5 ? 'high' : mean <= 2.5 ? 'low' : 'middle' };
  });
}

/** The same answer nearly everywhere says little: half the statements point the other way. */
export function sameAnswers(run: PersonalityRun): boolean {
  return [1, 2, 3, 4, 5].some((v) => run.answers.filter((a) => a === v).length >= 45);
}
