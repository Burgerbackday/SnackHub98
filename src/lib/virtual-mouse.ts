type VirtualMouseTarget = {
  id: number;
  disabled: () => boolean;
  measure: () => Promise<{ x: number; y: number; width: number; height: number } | null>;
  press: (location: { pageX: number; pageY: number; locationX: number; locationY: number }) => void;
};

const targets = new Map<number, VirtualMouseTarget>();
let nextId = 1;

export function registerVirtualMouseTarget(target: Omit<VirtualMouseTarget, 'id'>) {
  const id = nextId++;
  targets.set(id, { id, ...target });
  return () => targets.delete(id);
}

export async function dispatchVirtualMousePress(pageX: number, pageY: number) {
  const measured = await Promise.all([...targets.values()].map(async (target) => ({ target, rect: target.disabled() ? null : await target.measure() })));
  const matches = measured.filter((entry): entry is { target: VirtualMouseTarget; rect: { x: number; y: number; width: number; height: number } } => {
    const rect = entry.rect;
    return !!rect && rect.width > 0 && rect.height > 0 && pageX >= rect.x && pageX <= rect.x + rect.width && pageY >= rect.y && pageY <= rect.y + rect.height;
  });
  // Later-mounted controls normally belong to the frontmost dialog. Prefer
  // those before resolving nested controls by their visible area.
  matches.sort((a, b) => b.target.id - a.target.id || (a.rect.width * a.rect.height) - (b.rect.width * b.rect.height));
  const hit = matches[0];
  if (!hit) return false;
  hit.target.press({ pageX, pageY, locationX: pageX - hit.rect.x, locationY: pageY - hit.rect.y });
  return true;
}
