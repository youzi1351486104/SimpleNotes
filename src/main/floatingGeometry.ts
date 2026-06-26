import type { FloatingDockedEdge, FloatingExpandedSize, FloatingIconPosition } from '../shared/types';

export const defaultFloatingExpandedSize: FloatingExpandedSize = { width: 420, height: 300 };
export const collapsedFloatingSize = 72;

const dockedFloatingVerticalSize = { width: 32, height: 72 };
const dockedFloatingHorizontalSize = { width: 72, height: 32 };
const floatingEdgeSnapDistance = 24;

export type FloatingBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type CollapsedFloatingBoundsInput = {
  bounds: FloatingBounds;
  deltaX: number;
  deltaY: number;
  display: FloatingBounds;
  dockedEdge: FloatingDockedEdge | null;
  escapeEdge: FloatingDockedEdge | null;
};

type CollapsedFloatingBoundsResult = {
  bounds: FloatingBounds;
  escapeEdge: FloatingDockedEdge | null;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function isAwayFromEdge(edge: FloatingDockedEdge, deltaX: number, deltaY: number): boolean {
  if (edge === 'left') return deltaX > 0;
  if (edge === 'right') return deltaX < 0;
  if (edge === 'top') return deltaY > 0;
  return deltaY < 0;
}

export function dockedFloatingSize(edge: FloatingDockedEdge): { width: number; height: number } {
  return edge === 'left' || edge === 'right' ? dockedFloatingVerticalSize : dockedFloatingHorizontalSize;
}

export function clampFloatingPosition(
  position: FloatingIconPosition | null | undefined,
  display: FloatingBounds,
  width: number,
  height: number
): FloatingIconPosition | null {
  if (!position) return null;
  return {
    x: clamp(Math.round(position.x), display.x, display.x + display.width - width),
    y: clamp(Math.round(position.y), display.y, display.y + display.height - height)
  };
}

export function visibleExpandedBounds(
  bounds: { x: number; y: number },
  expandedSize: FloatingExpandedSize,
  display: FloatingBounds
): FloatingBounds {
  const width = Math.min(expandedSize.width, display.width);
  const height = Math.min(expandedSize.height, display.height);
  return {
    x: clamp(Math.round(bounds.x), display.x, display.x + display.width - width),
    y: clamp(Math.round(bounds.y), display.y, display.y + display.height - height),
    width,
    height
  };
}

export function collapsedFloatingBounds(input: CollapsedFloatingBoundsInput): CollapsedFloatingBoundsResult {
  const normalBounds = normalCollapsedBounds(input.bounds, input.display, input.dockedEdge);
  const target = {
    x: Math.round(normalBounds.x + input.deltaX),
    y: Math.round(normalBounds.y + input.deltaY)
  };
  const currentDockedEdge =
    input.dockedEdge ?? dockedEdgeForBounds(normalBounds, input.display, collapsedFloatingSize, collapsedFloatingSize);
  const nextEscapeEdge =
    currentDockedEdge && isAwayFromEdge(currentDockedEdge, input.deltaX, input.deltaY) ? currentDockedEdge : input.escapeEdge;
  const nearestDockedEdge = nextEscapeEdge
    ? null
    : dockedEdgeForBounds(
        { ...target, width: collapsedFloatingSize, height: collapsedFloatingSize },
        input.display,
        collapsedFloatingSize,
        collapsedFloatingSize
      );

  if (!nearestDockedEdge) {
    const nextPosition = clampFloatingPosition(target, input.display, collapsedFloatingSize, collapsedFloatingSize) ?? target;
    return {
      bounds: {
        ...input.bounds,
        ...nextPosition,
        width: collapsedFloatingSize,
        height: collapsedFloatingSize
      },
      escapeEdge: nextEscapeEdge
    };
  }

  return {
    bounds: normalDockedBounds(nearestDockedEdge, { ...normalBounds, ...target }, input.display),
    escapeEdge: nextEscapeEdge
  };
}

export function normalCollapsedBounds(
  bounds: FloatingBounds,
  display: FloatingBounds,
  dockedEdge: FloatingDockedEdge | null
): FloatingBounds {
  const edge = dockedEdge ?? dockedEdgeForBounds(bounds, display, bounds.width, bounds.height);
  const next = {
    x: bounds.x,
    y: bounds.y,
    width: collapsedFloatingSize,
    height: collapsedFloatingSize
  };
  if (edge === 'left') next.x = display.x;
  if (edge === 'right') next.x = display.x + display.width - collapsedFloatingSize;
  if (edge === 'top') next.y = display.y;
  if (edge === 'bottom') next.y = display.y + display.height - collapsedFloatingSize;
  next.x = clamp(next.x, display.x, display.x + display.width - collapsedFloatingSize);
  next.y = clamp(next.y, display.y, display.y + display.height - collapsedFloatingSize);
  return next;
}

export function normalDockedBounds(edge: FloatingDockedEdge, bounds: FloatingBounds, display: FloatingBounds): FloatingBounds {
  const next = {
    x: clamp(bounds.x, display.x, display.x + display.width - collapsedFloatingSize),
    y: clamp(bounds.y, display.y, display.y + display.height - collapsedFloatingSize),
    width: collapsedFloatingSize,
    height: collapsedFloatingSize
  };
  if (edge === 'left') next.x = display.x;
  if (edge === 'right') next.x = display.x + display.width - collapsedFloatingSize;
  if (edge === 'top') next.y = display.y;
  if (edge === 'bottom') next.y = display.y + display.height - collapsedFloatingSize;
  return next;
}

export function thinDockedBounds(edge: FloatingDockedEdge, bounds: FloatingBounds, display: FloatingBounds): FloatingBounds {
  const size = dockedFloatingSize(edge);
  const next = {
    x: clamp(bounds.x, display.x, display.x + display.width - size.width),
    y: clamp(bounds.y, display.y, display.y + display.height - size.height),
    width: size.width,
    height: size.height
  };
  if (edge === 'left') next.x = display.x;
  if (edge === 'right') next.x = display.x + display.width - size.width;
  if (edge === 'top') next.y = display.y;
  if (edge === 'bottom') next.y = display.y + display.height - size.height;
  return next;
}

export function dockedEdgeForPosition(
  position: FloatingIconPosition | null | undefined,
  display: FloatingBounds
): FloatingDockedEdge | null {
  if (!position) return null;
  return dockedEdgeForBounds({ ...position, width: collapsedFloatingSize, height: collapsedFloatingSize }, display);
}

export function dockedEdgeForBounds(
  bounds: FloatingBounds,
  display: FloatingBounds,
  width = bounds.width,
  height = bounds.height,
  ignoredEdge?: FloatingDockedEdge | null
): FloatingDockedEdge | null {
  const rightDistance = display.x + display.width - (bounds.x + width);
  const bottomDistance = display.y + display.height - (bounds.y + height);
  const edgeDistances = [
    {
      edge: 'left' as const,
      distance: Math.max(0, bounds.x - display.x),
      docked: bounds.x <= display.x + floatingEdgeSnapDistance
    },
    {
      edge: 'top' as const,
      distance: Math.max(0, bounds.y - display.y),
      docked: bounds.y <= display.y + floatingEdgeSnapDistance
    },
    {
      edge: 'right' as const,
      distance: Math.max(0, rightDistance),
      docked: rightDistance <= floatingEdgeSnapDistance
    },
    {
      edge: 'bottom' as const,
      distance: Math.max(0, bottomDistance),
      docked: bottomDistance <= floatingEdgeSnapDistance
    }
  ];
  return (
    edgeDistances
      .filter(({ edge, docked }) => docked && edge !== ignoredEdge)
      .sort((first, second) => first.distance - second.distance)[0]?.edge ?? null
  );
}
