// Robly, the brand's robot: scene images where it appears get its official PNG as a reference.

/** The official Robly in the playbook, as Codex can take it (PNG; the SVGs next to it cannot). */
export const ROBLY_REFERENCE = 'public/robly-avatar/robly-thumbsup.png';

/** Whether a scene (its image prompt or description) shows Robly (or, in one's own playbook, the mascot of that name). */
export function mentionsRobly(mascot: string | undefined, ...texts: (string | undefined)[]): boolean {
  if (mascot) return texts.some((t) => t?.toLowerCase().includes(mascot.toLowerCase()));
  return texts.some((t) => !!t && /\brobly\b|\brobot|\bmascot/i.test(t));
}
