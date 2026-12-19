import { describe, expect, it } from 'vitest';
import { SUBJECTS, type Subject } from './types';
import { createQueues, drawNextTask, type Queues } from './queues';
import { createSeededRng, type Rng } from './rng';
import { makeBank } from '../test/fixtures';

type Draw = { id: string; subject: Subject };

function drawMany(count: number, rng: Rng, bank: ReturnType<typeof makeBank>, start: Queues = createQueues()) {
  let queues = start;
  const draws: Draw[] = [];
  for (let i = 0; i < count; i++) {
    const draw = drawNextTask(queues, bank, rng);
    queues = draw.queues;
    draws.push({ id: draw.task.id, subject: draw.subject });
  }
  return { queues, draws };
}

describe('drawNextTask', () => {
  it('не мутирует входную очередь и возвращает задание выбранного предмета', () => {
    const bank = makeBank(2);
    const queues = createQueues();
    const snapshot = structuredClone(queues);
    const draw = drawNextTask(queues, bank, createSeededRng(1));
    expect(queues).toEqual(snapshot);
    expect(draw.task.subject).toBe(draw.subject);
    expect(bank[draw.subject].map(t => t.id)).toContain(draw.task.id);
  });

  it('за 240 выдач выдаёт каждое из 60×4 заданий ровно один раз и чередует предметы блоками по 4', () => {
    const bank = makeBank(60);
    const { draws } = drawMany(240, createSeededRng(42), bank);
    expect(new Set(draws.map(d => d.id)).size).toBe(240);
    for (let i = 0; i < 240; i += 4) {
      expect(new Set(draws.slice(i, i + 4).map(d => d.subject)).size).toBe(4);
    }
  });

  it('на границе двух циклов не повторяет предмет, а внутри предмета — задание', () => {
    const bank = makeBank(60);
    const { draws } = drawMany(480, createSeededRng(42), bank);
    const first = draws.slice(0, 240);
    const second = draws.slice(240, 480);
    for (const cycle of [first, second]) {
      expect(new Set(cycle.map(d => d.id)).size).toBe(240);
      for (let i = 0; i < 240; i += 4) {
        expect(new Set(cycle.slice(i, i + 4).map(d => d.subject)).size).toBe(4);
      }
    }
    expect(first[239]!.subject).not.toBe(second[0]!.subject);
    for (const subject of SUBJECTS) {
      const lastInFirst = first.filter(d => d.subject === subject).at(-1)!;
      const firstInSecond = second.find(d => d.subject === subject)!;
      expect(firstInSecond.id).not.toBe(lastInFirst.id);
    }
  });

  it('не зависает и чередует предметы при банке из одного задания на предмет', () => {
    const bank = makeBank(1);
    const rng = createSeededRng(7);
    let queues: Queues = createQueues();
    let previous: Subject | null = null;
    for (let i = 0; i < 24; i++) {
      const draw = drawNextTask(queues, bank, rng);
      queues = draw.queues;
      expect(draw.subject).not.toBe(previous);
      previous = draw.subject;
      expect(SUBJECTS).toContain(draw.subject);
    }
  });

  it('продолжает работу после сериализации и разбора очередей', () => {
    const bank = makeBank(60);
    const rng = createSeededRng(9);
    const first = drawMany(17, rng, bank);
    const revived = JSON.parse(JSON.stringify(first.queues)) as Queues;
    const second = drawMany(223, rng, bank, revived);
    const ids = [...first.draws, ...second.draws].map(d => d.id);
    expect(new Set(ids).size).toBe(240);
  });
});
