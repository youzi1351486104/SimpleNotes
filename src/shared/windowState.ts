export type AutoCollapseGuards = {
  mouseInside?: boolean;
  resizing?: boolean;
  dragging?: boolean;
  menuOpen?: boolean;
  renaming?: boolean;
  composingText?: boolean;
};

export function shouldCancelAutoCollapse(guards: AutoCollapseGuards): boolean {
  return Boolean(
    guards.mouseInside ||
      guards.resizing ||
      guards.dragging ||
      guards.menuOpen ||
      guards.renaming ||
      guards.composingText
  );
}
