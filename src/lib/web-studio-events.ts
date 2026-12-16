export type WebProject = { html: string; css: string; js: string };
export type WebStudioBrief = { brief: string; imageName?: string; project?: WebProject };

const listeners = new Set<(brief: WebStudioBrief) => void>();
let pending: WebStudioBrief | null = null;

export function publishWebStudioBrief(brief: WebStudioBrief) {
  pending = brief;
  listeners.forEach((listener) => listener(brief));
}

export function subscribeWebStudioBriefs(listener: (brief: WebStudioBrief) => void) {
  listeners.add(listener);
  if (pending) listener(pending);
  return () => { listeners.delete(listener); };
}
