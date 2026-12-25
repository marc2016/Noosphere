import type { Commit } from '../types.ts';

export interface Segment {
  /** Lane at the upper and at the lower end. */
  from: number;
  to: number;
  /** The upper half leads to the commit dot, the lower half away from it. */
  part: 'upper' | 'lower' | 'full';
  color: number;
}

export interface GraphRow {
  lane: number;
  color: number;
  /** Number of lanes this row needs. */
  lanes: number;
  segments: Segment[];
}

/**
 * Assigns commits to lanes, one row at a time. Children must come before
 * their parents. A lane keeps its position until it ends, so lines stay
 * straight, and the leftmost free lane is reused.
 */
export class GraphLayout {
  private lanes: ({ next: string; color: number } | undefined)[] = [];
  private colors = 0;

  add(commit: Commit): GraphRow {
    const { lanes } = this;
    const segments: Segment[] = [];
    let lane = lanes.findIndex((l) => l?.next === commit.hash);
    const isTip = lane < 0;
    if (isTip) lane = this.freeLane();
    const color = isTip ? this.colors++ : lanes[lane]!.color;

    let width = Math.max(lanes.length, lane + 1);
    lanes.forEach((l, i) => {
      if (!l) return;
      if (l.next !== commit.hash) {
        segments.push({ from: i, to: i, part: 'full', color: l.color });
      } else {
        segments.push({ from: i, to: lane, part: 'upper', color: l.color });
        lanes[i] = undefined;
      }
    });

    commit.parents.forEach((parent, i) => {
      // The first parent always continues this lane. If other lanes lead to
      // it as well, they come together at the parent's row.
      let target = i === 0 ? -1 : lanes.findIndex((l) => l?.next === parent);
      if (target < 0) {
        target = i === 0 ? lane : this.freeLane();
        lanes[target] = { next: parent, color: i === 0 ? color : this.colors++ };
      }
      segments.push({ from: lane, to: target, part: 'lower', color: i === 0 ? color : lanes[target]!.color });
    });

    width = Math.max(width, lanes.length);
    while (lanes.length && !lanes[lanes.length - 1]) lanes.pop();
    return { lane, color, lanes: width, segments };
  }

  private freeLane(): number {
    const free = this.lanes.findIndex((l) => !l);
    return free < 0 ? this.lanes.length : free;
  }
}
