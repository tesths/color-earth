import { emptyStudents, validateColors } from './state.js';

export class ClassroomStore {
  students = emptyStudents();
  round = crypto.randomUUID();

  snapshot() {
    return { round: this.round, students: structuredClone(this.students) };
  }

  save(id, colors, round) {
    if (round !== this.round) return { stale: true };
    const row = this.students[id - 1];
    if (!Number.isInteger(id) || !row) return { error: '无效组号' };
    const error = validateColors(colors);
    if (error) return { error };
    row.colors = { ...colors };
    row.revision++;
    row.updatedAt = Date.now();
    return { entry: structuredClone(row) };
  }

  clear() {
    this.round = crypto.randomUUID();
    this.students = emptyStudents();
    return this.snapshot();
  }
}
